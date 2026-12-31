import { BadRequestException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { sanitizeAiText } from '../ai/guardrails/sanitize-output';
import { buildPrompt } from '../ai/registry/prompt-registry';
import { GeminiExecutorService } from '../ai/services/core/gemini-executor.service';
import { SettingsService } from '../settings/settings.service';
import { userIdOr } from '../shared/user/default-user';
import {
  buildGroundedResearchOptions,
  buildMinimalResearchPreview,
  detectForbiddenAiIntent,
  namesToHide,
  sanitizeResearchCriteriaText,
  type ResearchExecutionResult,
  type ResearchOptionItem,
  type ResearchPreviewResult,
} from './relationship-ai.rules';
import type { ExecuteResearchDto, PreviewResearchDto } from './relationship-research.dto';
import { RelationshipVaultService } from './relationship-vault.service';
import type { NoteDecryptedPayload, PersonDecryptedPayload } from './relationships.types';
import { RelationshipDateIdea } from './schemas/relationship-date-idea.schema';
import { RelationshipNote } from './schemas/relationship-note.schema';
import { RelationshipPerson } from './schemas/relationship-person.schema';
import { decryptPayload } from './vault-crypto.util';

function assertObjectId(id: string, label: string): void {
  if (!isValidObjectId(id)) throw new BadRequestException(`${label} inválido.`);
}

/**
 * Pesquisa sob pedido com IA (Fase 20 — Fatia 6, Itens 36–39):
 * - Prévia mínima editável obrigatória antes de enviar (sem nome, contato, saúde, brigas ou "Meu lado").
 * - Recusa determinística sem IA para julgar brigas, avaliar relação ou redigir mensagens/desculpas.
 * - Funciona 100% com a IA desligada (recorre apenas às notas/encontros cifrados do cofre).
 * - Toda opção da IA volta marcada como `isSuggestion: true`, nunca como gosto confirmado.
 */
@Injectable()
export class RelationshipResearchService {
  private readonly logger = new Logger(RelationshipResearchService.name);

  constructor(
    @InjectModel(RelationshipPerson.name)
    private readonly personModel: Model<RelationshipPerson>,
    @InjectModel(RelationshipNote.name)
    private readonly noteModel: Model<RelationshipNote>,
    @InjectModel(RelationshipDateIdea.name)
    private readonly dateIdeaModel: Model<RelationshipDateIdea>,
    private readonly vault: RelationshipVaultService,
    @Optional() private readonly executor?: GeminiExecutorService,
    @Optional() private readonly settings?: SettingsService,
  ) {}

  /** Nenhum nome do Diário sai na pesquisa: nem o da pessoa, nem o de quem está em volta dela. */
  private async loadPersonAndForbiddenNames(
    uid: string,
    dek: Buffer,
    personId: string,
  ): Promise<string[]> {
    assertObjectId(personId, 'ID da pessoa');
    const doc = await this.personModel
      .findOne({ _id: { $eq: String(personId) }, userId: { $eq: uid } })
      .lean()
      .exec();
    if (!doc) throw new NotFoundException('Pessoa não encontrada no Diário.');
    const everyone = await this.personModel
      .find({ userId: { $eq: uid } })
      .select('encryptedPayload')
      .lean()
      .exec();
    return namesToHide(
      [doc, ...everyone].flatMap(({ encryptedPayload }) => {
        const person = decryptPayload<PersonDecryptedPayload>(dek, encryptedPayload);
        const circle = (person.circle ?? []).map(({ name }) => name);
        return [person.displayName, person.nickname, ...circle];
      }),
    );
  }

  private async loadLinkedNoteText(
    uid: string,
    dek: Buffer,
    personId: string,
    noteId?: string | null,
  ): Promise<{ id: string | null; text: string }> {
    if (!noteId) return { id: null, text: '' };
    assertObjectId(noteId, 'ID da nota');
    const doc = await this.noteModel
      .findOne({
        _id: { $eq: String(noteId) },
        userId: { $eq: uid },
        personId: { $eq: String(personId) },
      })
      .lean()
      .exec();
    if (!doc) return { id: null, text: '' };
    const payload = decryptPayload<NoteDecryptedPayload>(dek, doc.encryptedPayload);
    return { id: String(doc._id), text: payload.text };
  }

  private async buildLocalFallbackOptions(
    uid: string,
    dek: Buffer,
    personId: string,
    consultedAt: string,
    linkedNoteReason: string,
  ): Promise<ResearchOptionItem[]> {
    const [noteDocs, ideaDocs] = await Promise.all([
      this.noteModel
        .find({ userId: { $eq: uid }, personId: { $eq: String(personId) } })
        .sort({ createdAt: -1 })
        .limit(6)
        .lean()
        .exec(),
      this.dateIdeaModel
        .find({ userId: { $eq: uid }, personId: { $eq: String(personId) } })
        .sort({ createdAt: -1 })
        .limit(4)
        .lean()
        .exec(),
    ]);

    const options: ResearchOptionItem[] = [];
    for (const idea of ideaDocs.slice(0, 2)) {
      const payload = decryptPayload<{ title: string; notes?: string }>(dek, idea.encryptedPayload);
      options.push({
        title: payload.title,
        summary: payload.notes || 'Ideia já guardada no seu banco de encontros.',
        url: null,
        consultedAt,
        linkedNoteReason: linkedNoteReason || 'Do seu banco de encontros (offline, sem IA)',
        isSuggestion: true,
        source: 'local_vault',
      });
    }
    for (const note of noteDocs.slice(0, 2)) {
      const payload = decryptPayload<NoteDecryptedPayload>(dek, note.encryptedPayload);
      options.push({
        title: payload.text.slice(0, 80),
        summary: 'Pista anotada por você no Mapa da Pessoa.',
        url: null,
        consultedAt,
        linkedNoteReason: linkedNoteReason || 'Baseado nas suas próprias notas (offline, sem IA)',
        isSuggestion: true,
        source: 'local_vault',
      });
    }
    return options.slice(0, 4);
  }

  async previewResearch(
    userId: string | undefined,
    vaultToken: string | undefined,
    dto: PreviewResearchDto,
  ): Promise<ResearchPreviewResult> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    const forbiddenNames = await this.loadPersonAndForbiddenNames(uid, dek, dto.personId);
    const linked = await this.loadLinkedNoteText(uid, dek, dto.personId, dto.linkedNoteId);

    const refusal = detectForbiddenAiIntent(dto.queryText ?? '');
    if (refusal) {
      return {
        blocked: true,
        refusal,
        previewText: '',
        removedItems: [],
        linkedNoteId: linked.id,
        linkedNoteExcerpt: linked.text.slice(0, 120),
      };
    }

    const { previewText, removedItems } = buildMinimalResearchPreview({
      kind: dto.kind,
      queryText: dto.queryText,
      linkedNoteText: linked.text,
      maxBudgetBrl: dto.maxBudgetBrl,
      whenHint: dto.whenHint,
      cityHint: dto.cityHint,
      forbiddenNames,
    });

    return {
      blocked: false,
      refusal: null,
      previewText,
      removedItems,
      linkedNoteId: linked.id,
      linkedNoteExcerpt: linked.text.slice(0, 120),
    };
  }

  async executeResearch(
    userId: string | undefined,
    vaultToken: string | undefined,
    dto: ExecuteResearchDto,
  ): Promise<ResearchExecutionResult> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    const consultedAt = await this.vault.today(uid);

    if (dto.previewConfirmed !== true) {
      throw new BadRequestException('Confirme a prévia mínima do texto antes de pesquisar (Item 37).');
    }

    // Item 39: recusa determinística antes de tocar qualquer modelo de IA.
    const refusal = detectForbiddenAiIntent(dto.approvedPreviewText);
    if (refusal) {
      return {
        blocked: true,
        refusal,
        aiUsed: false,
        consultedAt,
        approvedPreviewText: '',
        notice: refusal.reason,
        options: [],
      };
    }

    const forbiddenNames = await this.loadPersonAndForbiddenNames(uid, dek, dto.personId);
    const linked = await this.loadLinkedNoteText(uid, dek, dto.personId, dto.linkedNoteId);
    const { cleaned } = sanitizeResearchCriteriaText(dto.approvedPreviewText, forbiddenNames);
    if (!cleaned) {
      throw new BadRequestException(
        'Informe pelo menos um critério mínimo (ex.: "gosta de peônias, até R$ 150").',
      );
    }

    const linkedNoteReason = linked.text
      ? `Ligado à nota: "${linked.text.slice(0, 80)}"`
      : 'Critérios mínimos informados na pesquisa';

    const [userSettings, vaultStatus] = await Promise.all([
      this.settings ? this.settings.getSettings(uid).catch(() => null) : Promise.resolve(null),
      typeof this.vault.getStatus === 'function'
        ? this.vault.getStatus(uid, vaultToken).catch(() => null)
        : Promise.resolve(null),
    ]);
    const aiDisabled =
      !this.executor ||
      vaultStatus?.researchAiEnabled === false ||
      (userSettings &&
        'aiEnabled' in userSettings &&
        (userSettings as { aiEnabled?: boolean }).aiEnabled === false);

    if (aiDisabled) {
      const localOptions = await this.buildLocalFallbackOptions(
        uid,
        dek,
        dto.personId,
        consultedAt,
        linkedNoteReason,
      );
      return {
        blocked: false,
        refusal: null,
        aiUsed: false,
        consultedAt,
        approvedPreviewText: cleaned,
        notice:
          'A IA está desligada — exibindo apenas pistas locais do seu próprio cofre (tudo funciona sem IA).',
        options: localOptions,
      };
    }

    const prompt = buildPrompt('relationships.research-suggestions', {
      kind: dto.kind,
      approvedPreviewText: cleaned,
    });

    try {
      const found = await this.executor.searchGrounded(prompt, {
        promptId: 'relationships.research-suggestions',
        // com pouco teto, um modelo com raciocínio gasta tudo pensando e a resposta vem vazia
        maxOutputTokens: 4096,
      });
      const options = buildGroundedResearchOptions(
        sanitizeAiText(found.text),
        found.sources,
        consultedAt,
        linkedNoteReason,
      );
      return {
        blocked: false,
        refusal: null,
        aiUsed: true,
        consultedAt,
        approvedPreviewText: cleaned,
        notice:
          'Opções trazidas sob pedido apenas com o texto da prévia — marcadas como sugestão (nunca gosto confirmado).',
        options,
      };
    } catch (err) {
      this.logger.warn(`Pesquisa sob pedido em fallback local: ${String(err)}`);
      const localOptions = await this.buildLocalFallbackOptions(
        uid,
        dek,
        dto.personId,
        consultedAt,
        linkedNoteReason,
      );
      return {
        blocked: false,
        refusal: null,
        aiUsed: false,
        consultedAt,
        approvedPreviewText: cleaned,
        notice:
          'Pesquisa web indisponível no momento — exibindo sugestões locais das suas notas (sem enviar dados).',
        options: localOptions,
      };
    }
  }
}
