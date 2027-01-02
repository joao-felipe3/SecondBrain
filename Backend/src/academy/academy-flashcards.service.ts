import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, type Model, type Types } from 'mongoose';
import { generateValidated } from '../ai/guardrails/validated-generation';
import { buildPrompt } from '../ai/registry/prompt-registry';
import { GeminiService } from '../ai/services/core/gemini.service';
import { NotesService } from '../notes/notes.service';
import type { CreateFlashcardDto, UpdateFlashcardDto } from './academy-practice.dto';
import {
  MAX_FLASHCARDS_PER_TRACK,
  MAX_FRONT_LENGTH,
  MAX_BACK_LENGTH,
  buildFallbackFlashcards,
  dedupeCards,
  type FlashcardDraft,
  type FlashcardSource,
} from './academy-practice.rules';
import {
  MATURE_INTERVAL_DAYS,
  NEW_CARDS_PER_SESSION,
  applyReview,
  initialSrsState,
  previewIntervals,
  type ReviewGrade,
  type SrsState,
} from './academy-srs.rules';
import { sanitizeContextForAi } from './academy.rules';
import { AcademyService, type StudyTrackResponse } from './academy.service';
import { StudyFlashcard, type StudyFlashcardDocument } from './study-flashcard.schema';

export interface FlashcardResponse {
  id: string;
  trackId: string;
  moduleId: string | null;
  front: string;
  back: string;
  source: FlashcardSource;
  noteId: string | null;
  dueAt: Date;
  srs: {
    easeFactor: number;
    intervalDays: number;
    repetitions: number;
    lapses: number;
    lastReviewedAt: Date | null;
    lastGrade: ReviewGrade | null;
  };
  createdAt?: Date;
}

export interface FlashcardWithPreview extends FlashcardResponse {
  preview: Record<ReviewGrade, number>;
}

export interface ReviewStats {
  total: number;
  due: number;
  newCount: number;
  learning: number;
  mature: number;
}

export interface ReviewQueueResponse {
  cards: FlashcardWithPreview[];
  stats: ReviewStats;
}

export interface GenerateFlashcardsResult {
  cards: FlashcardResponse[];
  addedCount: number;
  usedAi: boolean;
  fallbackReason?: string;
}

export interface ReviewFlashcardResult {
  card: FlashcardResponse;
  stats: ReviewStats;
}

function collectStudyNotes(mod: StudyTrackResponse['modules'][number]): string[] {
  const notes: string[] = [];
  let totalChars = 0;
  for (const summary of mod.summaries) {
    const snippet = [summary.summary, ...summary.keyPoints].filter(Boolean).join(' — ');
    if (!snippet) continue;
    const clipped = snippet.slice(0, Math.max(0, 2400 - totalChars));
    if (!clipped) break;
    notes.push(clipped);
    totalChars += clipped.length;
    if (totalChars >= 2400) break;
  }
  return notes;
}

function toSrsState(doc: Pick<StudyFlashcard, 'srs' | 'dueAt'>): SrsState {
  return {
    easeFactor: doc.srs.easeFactor,
    intervalDays: doc.srs.intervalDays,
    repetitions: doc.srs.repetitions,
    lapses: doc.srs.lapses,
    dueAt: new Date(doc.dueAt),
    lastReviewedAt: doc.srs.lastReviewedAt ? new Date(doc.srs.lastReviewedAt) : null,
    lastGrade: doc.srs.lastGrade ?? null,
  };
}

@Injectable()
export class AcademyFlashcardsService {
  private readonly logger = new Logger(AcademyFlashcardsService.name);

  constructor(
    @InjectModel(StudyFlashcard.name)
    private readonly flashcards: Model<StudyFlashcardDocument>,
    private readonly academy: AcademyService,
    private readonly gemini: GeminiService,
    private readonly notes: NotesService,
  ) {}

  private toCardResponse(doc: StudyFlashcardDocument): FlashcardResponse {
    const plain = doc.toObject<StudyFlashcard & { _id: Types.ObjectId }>();
    return {
      id: String(plain._id),
      trackId: plain.trackId,
      moduleId: plain.moduleId ?? null,
      front: plain.front,
      back: plain.back,
      source: plain.source,
      noteId: plain.noteId ?? null,
      dueAt: new Date(plain.dueAt),
      srs: {
        easeFactor: plain.srs.easeFactor,
        intervalDays: plain.srs.intervalDays,
        repetitions: plain.srs.repetitions,
        lapses: plain.srs.lapses,
        lastReviewedAt: plain.srs.lastReviewedAt ? new Date(plain.srs.lastReviewedAt) : null,
        lastGrade: plain.srs.lastGrade ?? null,
      },
      createdAt: plain.createdAt,
    };
  }

  private async findOwnedCard(
    userId: string,
    trackId: string,
    cardId: string,
  ): Promise<StudyFlashcardDocument> {
    if (!isValidObjectId(cardId)) {
      throw new NotFoundException('Flashcard não encontrado.');
    }
    const track = await this.academy.getById(userId, trackId);
    const doc = await this.flashcards.findOne({
      _id: { $eq: cardId },
      userId,
      trackId: { $eq: track.id },
    });
    if (!doc) throw new NotFoundException('Flashcard não encontrado.');
    return doc;
  }

  async listCards(userId: string, trackId: string, moduleId?: string): Promise<FlashcardResponse[]> {
    const track = await this.academy.getById(userId, trackId);
    const trimmed = typeof moduleId === 'string' ? moduleId.trim() : '';
    const matched = trimmed ? track.modules.find((mod) => mod.id === trimmed) : undefined;
    if (trimmed && !matched) return [];

    const filter = matched
      ? { userId, trackId: { $eq: track.id }, moduleId: { $eq: matched.id } }
      : { userId, trackId: { $eq: track.id } };
    const docs = await this.flashcards
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(MAX_FLASHCARDS_PER_TRACK);
    return docs.map((doc) => this.toCardResponse(doc));
  }

  /** Os cartões que podem sair do app. O que nasceu de uma nota segue a nota: a particular não chega à IA por ele. */
  async sharedCards<T extends { noteId?: string | null }>(
    userId: string,
    cards: T[],
    canReadNotes: boolean,
  ): Promise<T[]> {
    const noteIds = cards.flatMap(({ noteId }) => noteId ?? []);
    if (!noteIds.length) return cards;
    const open = canReadNotes
      ? await this.notes.shareableIds(userId, [...new Set(noteIds)])
      : new Set<string>();
    return cards.filter(({ noteId }) => !noteId || open.has(noteId));
  }

  async computeStats(userId: string, trackId: string, now = new Date()): Promise<ReviewStats> {
    const scope = { userId, trackId: { $eq: trackId } };
    const [total, due, newCount, learning, mature] = await Promise.all([
      this.flashcards.countDocuments(scope),
      this.flashcards.countDocuments({ ...scope, dueAt: { $lte: now } }),
      this.flashcards.countDocuments({ ...scope, 'srs.repetitions': 0, 'srs.lapses': 0 }),
      this.flashcards.countDocuments({
        ...scope,
        'srs.repetitions': { $gt: 0 },
        'srs.intervalDays': { $lt: MATURE_INTERVAL_DAYS },
      }),
      this.flashcards.countDocuments({
        ...scope,
        'srs.intervalDays': { $gte: MATURE_INTERVAL_DAYS },
      }),
    ]);
    return { total, due, newCount, learning, mature };
  }

  private async draftCards(
    track: StudyTrackResponse,
    mod: StudyTrackResponse['modules'][number],
    existingFronts: string[],
    count: number,
  ): Promise<{ drafts: FlashcardDraft[]; source: 'ai' | 'rule'; usedAi: boolean; reason?: string }> {
    const fallback = (reason: string) => ({
      drafts: buildFallbackFlashcards({
        moduleTitle: mod.title,
        moduleSummary: mod.summary,
        objectives: mod.objectives,
        summaries: mod.summaries,
        count,
      }),
      source: 'rule' as const,
      usedAi: false,
      reason,
    });

    if (!track.privacy.allowAi) {
      return fallback('IA desligada nas configurações de privacidade desta trilha.');
    }

    const safeCtx = sanitizeContextForAi({
      topic: track.topic,
      goal: track.goal,
      currentBackground: track.currentBackground,
      weeklyHours: track.weeklyHours,
      tutor: track.tutor,
      privacy: track.privacy,
      completedModuleTitles: [],
    });

    try {
      const prompt = buildPrompt('academy.flashcards', {
        topic: safeCtx.topic,
        goal: safeCtx.goal,
        background: safeCtx.background,
        complexity: safeCtx.complexity,
        moduleTitle: mod.title,
        moduleSummary: mod.summary,
        objectives: mod.objectives,
        studyNotes: collectStudyNotes(mod),
        existingFronts: existingFronts.slice(0, 30),
        count,
      });
      const generated = await generateValidated(this.gemini, 'academy.flashcards', prompt, {
        responseMimeType: 'application/json',
        maxOutputTokens: 2400,
        temperature: 0.4,
      });
      return { drafts: generated.cards, source: 'ai', usedAi: true };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'IA indisponível';
      this.logger.warn(`[academy] Fallback local nos flashcards de ${mod.id}: ${msg}`);
      return fallback('Flashcards gerados no modo local (IA indisponível ou fora do teto diário).');
    }
  }

  async generateForModule(
    userId: string,
    trackId: string,
    moduleId: string,
    count = 8,
    now = new Date(),
  ): Promise<GenerateFlashcardsResult> {
    const track = await this.academy.getById(userId, trackId);
    const mod = track.modules.find((item) => item.id === moduleId);
    if (!mod) throw new NotFoundException('Módulo não encontrado na trilha.');

    const currentCount = await this.flashcards.countDocuments({
      userId,
      trackId: { $eq: track.id },
    });
    const remaining = MAX_FLASHCARDS_PER_TRACK - currentCount;
    if (remaining <= 0) {
      throw new BadRequestException(
        `Limite de ${MAX_FLASHCARDS_PER_TRACK} flashcards por trilha atingido.`,
      );
    }

    const existingDocs = await this.flashcards
      .find({ userId, trackId: { $eq: track.id }, moduleId: { $eq: mod.id } })
      .sort({ createdAt: -1 })
      .limit(300);
    const existingFronts = existingDocs.map((doc) => doc.front);
    const desired = Math.max(1, Math.min(12, Math.round(count)));
    const shared = await this.sharedCards(userId, existingDocs, track.privacy.useMyNotes);
    const drafted = await this.draftCards(
      track,
      mod,
      shared.map((doc) => doc.front),
      desired,
    );
    const unique = dedupeCards(existingFronts, drafted.drafts, Math.min(desired, remaining));

    if (!unique.length) {
      return {
        cards: [],
        addedCount: 0,
        usedAi: drafted.usedAi,
        fallbackReason: drafted.reason ?? 'Todos os flashcards sugeridos já existiam neste módulo.',
      };
    }

    const cards = await this.insertCards(userId, track.id, mod.id, unique, drafted.source, now);
    return {
      cards,
      addedCount: cards.length,
      usedAi: drafted.usedAi,
      ...(drafted.reason ? { fallbackReason: drafted.reason } : {}),
    };
  }

  /** Cartões já escritos, pelo Claude (ADR-040) ou a partir de uma nota. Pergunta que já existe na trilha não repete. */
  async addCards(
    userId: string,
    trackId: string,
    moduleId: string | null,
    drafts: FlashcardDraft[],
    noteId: string | null = null,
    now = new Date(),
  ): Promise<{ cards: FlashcardResponse[]; skipped: number }> {
    const track = await this.academy.getById(userId, trackId);
    if (moduleId && !track.modules.some((mod) => mod.id === moduleId)) {
      throw new NotFoundException('Módulo não encontrado na trilha.');
    }
    const existing = await this.listCards(userId, track.id);
    const remaining = MAX_FLASHCARDS_PER_TRACK - existing.length;
    const unique = dedupeCards(
      existing.map((card) => card.front),
      drafts,
      drafts.length,
    );
    if (unique.length > remaining) {
      throw new BadRequestException(
        `Cabem mais ${Math.max(0, remaining)} flashcards nesta trilha (o limite é ${MAX_FLASHCARDS_PER_TRACK}).`,
      );
    }
    const cards = unique.length
      ? await this.insertCards(userId, track.id, moduleId, unique, 'ai', now, noteId)
      : [];
    return { cards, skipped: drafts.length - cards.length };
  }

  private async insertCards(
    userId: string,
    trackId: string,
    moduleId: string | null,
    cards: FlashcardDraft[],
    source: FlashcardSource,
    now: Date,
    noteId: string | null = null,
  ): Promise<FlashcardResponse[]> {
    const init = initialSrsState(now);
    const docs = await this.flashcards.insertMany(
      cards.map((card) => ({
        userId,
        trackId,
        moduleId,
        front: card.front,
        back: card.back,
        source: card.source ?? source,
        noteId,
        dueAt: init.dueAt,
        srs: {
          easeFactor: init.easeFactor,
          intervalDays: init.intervalDays,
          repetitions: init.repetitions,
          lapses: init.lapses,
          lastReviewedAt: null,
          lastGrade: null,
        },
      })),
    );
    return docs.map((doc) => this.toCardResponse(doc));
  }

  async createCard(
    userId: string,
    trackId: string,
    dto: CreateFlashcardDto,
    now = new Date(),
  ): Promise<FlashcardResponse> {
    const track = await this.academy.getById(userId, trackId);
    const count = await this.flashcards.countDocuments({ userId, trackId: { $eq: track.id } });
    if (count >= MAX_FLASHCARDS_PER_TRACK) {
      throw new BadRequestException(
        `Limite de ${MAX_FLASHCARDS_PER_TRACK} flashcards por trilha atingido.`,
      );
    }

    const rawModId = dto.moduleId?.trim() || '';
    const matchedMod = rawModId ? track.modules.find((mod) => mod.id === rawModId) : undefined;
    if (rawModId && !matchedMod) {
      throw new NotFoundException('Módulo não encontrado na trilha.');
    }

    const init = initialSrsState(now);
    const doc = await this.flashcards.create({
      userId,
      trackId: track.id,
      moduleId: matchedMod?.id ?? null,
      front: dto.front.trim().slice(0, MAX_FRONT_LENGTH),
      back: dto.back.trim().slice(0, MAX_BACK_LENGTH),
      source: 'manual',
      dueAt: init.dueAt,
      srs: {
        easeFactor: init.easeFactor,
        intervalDays: init.intervalDays,
        repetitions: init.repetitions,
        lapses: init.lapses,
        lastReviewedAt: null,
        lastGrade: null,
      },
    });
    return this.toCardResponse(doc);
  }

  async updateCard(
    userId: string,
    trackId: string,
    cardId: string,
    dto: UpdateFlashcardDto,
    now = new Date(),
  ): Promise<FlashcardResponse> {
    const doc = await this.findOwnedCard(userId, trackId, cardId);
    if (dto.front !== undefined) doc.front = dto.front.trim().slice(0, MAX_FRONT_LENGTH);
    if (dto.back !== undefined) doc.back = dto.back.trim().slice(0, MAX_BACK_LENGTH);
    if (dto.resetProgress) {
      const init = initialSrsState(now);
      doc.dueAt = init.dueAt;
      doc.srs = {
        easeFactor: init.easeFactor,
        intervalDays: init.intervalDays,
        repetitions: init.repetitions,
        lapses: init.lapses,
        lastReviewedAt: null,
        lastGrade: null,
      };
      doc.markModified('srs');
    }
    await doc.save();
    return this.toCardResponse(doc);
  }

  async removeCard(
    userId: string,
    trackId: string,
    cardId: string,
  ): Promise<{ deleted: true; id: string }> {
    const doc = await this.findOwnedCard(userId, trackId, cardId);
    await doc.deleteOne();
    return { deleted: true, id: cardId };
  }

  async getQueue(
    userId: string,
    trackId: string,
    limit = 40,
    now = new Date(),
  ): Promise<ReviewQueueResponse> {
    const track = await this.academy.getById(userId, trackId);
    const maxItems = Math.max(1, Math.min(100, Math.round(Number(limit) || 40)));
    const scope = { userId, trackId: { $eq: track.id } };

    const dueDocs = await this.flashcards
      .find({
        ...scope,
        dueAt: { $lte: now },
        $or: [{ 'srs.repetitions': { $gt: 0 } }, { 'srs.lapses': { $gt: 0 } }],
      })
      .sort({ dueAt: 1 })
      .limit(maxItems);

    const newLimit = Math.min(NEW_CARDS_PER_SESSION, Math.max(0, maxItems - dueDocs.length));
    const newDocs =
      newLimit > 0
        ? await this.flashcards
            .find({
              ...scope,
              'srs.repetitions': 0,
              'srs.lapses': 0,
            })
            .sort({ createdAt: 1 })
            .limit(newLimit)
        : [];

    const cards: FlashcardWithPreview[] = [...dueDocs, ...newDocs].map((doc) => ({
      ...this.toCardResponse(doc),
      preview: previewIntervals(toSrsState(doc), now),
    }));
    const stats = await this.computeStats(userId, track.id, now);
    return { cards, stats };
  }

  async reviewCard(
    userId: string,
    trackId: string,
    cardId: string,
    grade: ReviewGrade,
    now = new Date(),
  ): Promise<ReviewFlashcardResult> {
    const doc = await this.findOwnedCard(userId, trackId, cardId);
    const next = applyReview(toSrsState(doc), grade, now);
    doc.dueAt = next.dueAt;
    doc.srs = {
      easeFactor: next.easeFactor,
      intervalDays: next.intervalDays,
      repetitions: next.repetitions,
      lapses: next.lapses,
      lastReviewedAt: next.lastReviewedAt,
      lastGrade: next.lastGrade,
    };
    doc.markModified('srs');
    await doc.save();

    const stats = await this.computeStats(userId, doc.trackId, now);
    return { card: this.toCardResponse(doc), stats };
  }

  async dueCounts(userId: string, now = new Date()): Promise<Record<string, number>> {
    const rows = await this.flashcards.aggregate<{ _id: string; count: number }>([
      { $match: { userId, dueAt: { $lte: now } } },
      { $group: { _id: '$trackId', count: { $sum: 1 } } },
    ]);
    const counts: Record<string, number> = {};
    for (const row of rows) {
      if (row._id) counts[row._id] = row.count;
    }
    return counts;
  }

  async clearTrack(userId: string, trackId: string): Promise<{ cleared: true }> {
    const track = await this.academy.getById(userId, trackId);
    await this.flashcards.deleteMany({ userId, trackId: { $eq: track.id } });
    return { cleared: true };
  }
}
