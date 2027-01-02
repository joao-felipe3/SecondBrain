import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { generateValidated } from '../ai/guardrails/validated-generation';
import { buildPrompt } from '../ai/registry/prompt-registry';
import { GeminiService } from '../ai/services/core/gemini.service';
import { NotesService } from '../notes/notes.service';
import { AcademyFlashcardsService } from './academy-flashcards.service';
import type { DraftNoteCardsDto, SaveNoteCardsDto } from './academy-practice.dto';
import {
  MAX_NOTE_TEXT_FOR_AI,
  cardsForText,
  dedupeCards,
  type FlashcardDraft,
} from './academy-practice.rules';
import { sanitizeContextForAi } from './academy.rules';
import { AcademyService } from './academy.service';

export interface NoteCardDrafts {
  cards: FlashcardDraft[];
  /** Por que veio vazio, ou o que a IA deixou de ler. */
  notice?: string;
}

/** As notas da pessoa como material de estudo (Fase 18, itens 16 e 17). */
@Injectable()
export class AcademyNotesService {
  private readonly logger = new Logger(AcademyNotesService.name);

  constructor(
    private readonly academy: AcademyService,
    private readonly flashcards: AcademyFlashcardsService,
    private readonly notes: NotesService,
    private readonly gemini: GeminiService,
  ) {}

  /** Sugestões da IA para a prévia. Nada é guardado: a pessoa aceita, muda ou descarta cada uma. */
  async draft(userId: string, trackId: string, dto: DraftNoteCardsDto): Promise<NoteCardDrafts> {
    const track = await this.academy.getById(userId, trackId);
    if (!track.privacy.allowAi) throw new BadRequestException('A IA está desligada nesta trilha.');
    if (!track.privacy.useMyNotes) {
      throw new BadRequestException('Ligue "Usar as minhas notas" nesta trilha para a IA ler a nota.');
    }
    const open = await this.notes.shareableIds(userId, [dto.noteId]);
    if (!open.has(dto.noteId)) {
      throw new BadRequestException(
        'A IA não lê esta nota: ela é particular ou ainda não foi guardada.',
      );
    }
    const mod = track.modules.find(({ id }) => id === dto.moduleId);
    if (dto.moduleId && !mod) throw new NotFoundException('Módulo não encontrado na trilha.');

    const existing = await this.flashcards.listCards(userId, track.id, mod?.id);
    const shared = await this.flashcards.sharedCards(userId, existing, true);
    const text = dto.text.trim().slice(0, MAX_NOTE_TEXT_FOR_AI);
    const context = sanitizeContextForAi({ ...track, completedModuleTitles: [] });
    try {
      const prompt = buildPrompt('academy.flashcards', {
        topic: context.topic,
        goal: context.goal,
        background: context.background,
        complexity: context.complexity,
        moduleTitle: mod?.title ?? track.title,
        moduleSummary: mod?.summary ?? '',
        objectives: [],
        studyNotes: [text],
        existingFronts: shared.map(({ front }) => front),
        count: cardsForText(text),
        onlyFromNotes: true,
      });
      const { cards } = await generateValidated(this.gemini, 'academy.flashcards', prompt, {
        responseMimeType: 'application/json',
        maxOutputTokens: 2400,
        temperature: 0.3,
      });
      const fresh = dedupeCards(
        existing.map(({ front }) => front),
        cards,
        cards.length,
      );
      if (!fresh.length) return { cards: [], notice: 'O que a IA sugeriu já está no baralho.' };
      return dto.text.trim().length > text.length
        ? {
            cards: fresh,
            notice: 'O texto é longo: a IA leu só o começo. Para o resto, escolha um trecho.',
          }
        : { cards: fresh };
    } catch (error) {
      const why = error instanceof Error ? error.message : 'IA indisponível';
      this.logger.warn(`[academy] Sem sugestão de cartões para a nota ${dto.noteId}: ${why}`);
      return { cards: [], notice: 'A IA não respondeu agora. Dá para escrever os cartões à mão.' };
    }
  }

  save(userId: string, trackId: string, { noteId, moduleId, cards }: SaveNoteCardsDto) {
    return this.flashcards.addCards(userId, trackId, moduleId || null, cards, noteId);
  }
}
