import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { randomUUID } from 'node:crypto';
import { CommitmentsService } from '../routine/commitments/commitments.service';
import { isDayKey } from '../routine/routine.util';
import { userIdOr } from '../shared/user/default-user';
import { RelationshipVaultService } from './relationship-vault.service';
import type {
  CreateRelationshipNoteDto,
  CreateRelationshipThreadDto,
  UpdateRelationshipNoteDto,
  UpdateRelationshipThreadDto,
  TouchPersonContactDto,
  UpsertCircleMemberDto,
  UpsertPersonDto,
  UpsertPersonGoalDto,
} from './relationships.dto';
import {
  defaultFollowUp,
  detectSafetyConcern,
  needsPeriodicReview,
  normalizeLookupText,
  suggestNoteCategory,
} from './relationships.rules';
import type {
  NoteCategory,
  NoteDecryptedPayload,
  NoteOrigin,
  PartnerEssentials,
  PersonCircleMember,
  PersonDecryptedPayload,
  PersonGoalItem,
  PersonRole,
  SafetySupportNotice,
  ThoughtOfYouSuggestion,
  ThreadDecryptedPayload,
  ThreadKind,
  ThreadStatus,
} from './relationships.types';
import { RelationshipAgreement } from './schemas/relationship-agreement.schema';
import { RelationshipCareItem } from './schemas/relationship-care-item.schema';
import { RelationshipDateIdea } from './schemas/relationship-date-idea.schema';
import { RelationshipDate } from './schemas/relationship-date.schema';
import { RelationshipGift } from './schemas/relationship-gift.schema';
import { RelationshipMoment } from './schemas/relationship-moment.schema';
import { RelationshipNote } from './schemas/relationship-note.schema';
import { RelationshipPerson } from './schemas/relationship-person.schema';
import { RelationshipProtectedBlock } from './schemas/relationship-protected-block.schema';
import { RelationshipReflection } from './schemas/relationship-reflection.schema';
import { RelationshipThread } from './schemas/relationship-thread.schema';
import { ProtectedWindowService } from '../shared/protected-window/protected-window.service';
import { decryptPayload, encryptPayload } from './vault-crypto.util';

export interface PersonView extends PersonDecryptedPayload {
  id: string;
  role: PersonRole;
  isPrimaryPartner: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NoteView extends NoteDecryptedPayload {
  id: string;
  personId: string;
  inInbox: boolean;
  needsReview: boolean;
  suggestedCategory: NoteCategory | null;
  suggestedReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ThreadView extends ThreadDecryptedPayload {
  id: string;
  personId: string;
  kind: ThreadKind;
  status: ThreadStatus;
  remindAt: string | null;
}

export interface NoteWriteResult {
  note: NoteView;
  safetyNotice: SafetySupportNotice;
}

export interface ThreadWriteResult {
  thread: ThreadView;
  safetyNotice: SafetySupportNotice;
}

function assertObjectId(id: string, label: string): void {
  if (!isValidObjectId(id)) {
    throw new BadRequestException(`${label} inválido.`);
  }
}

function asId(val: unknown): string {
  if (typeof val === 'string') return val;
  if (val && typeof (val as { toString?: () => string }).toString === 'function') {
    const s = (val as { toString: () => string }).toString();
    return s === '[object Object]' ? '' : s;
  }
  return '';
}

function asIso(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function cleanStringList(items: readonly string[] | undefined, max = 30): string[] {
  if (!items) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const text = String(raw).trim().slice(0, 80);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= max) break;
  }
  return out;
}

function normalizeEssentials(
  dto?: Partial<PartnerEssentials>,
  prev?: PartnerEssentials,
): PartnerEssentials {
  return {
    sizes: dto?.sizes !== undefined ? cleanStringList(dto.sizes) : (prev?.sizes ?? []),
    allergies: dto?.allergies !== undefined ? cleanStringList(dto.allergies) : (prev?.allergies ?? []),
    favorites: dto?.favorites !== undefined ? cleanStringList(dto.favorites) : (prev?.favorites ?? []),
    supportStyle:
      dto?.supportStyle !== undefined
        ? dto.supportStyle.trim().slice(0, 400)
        : (prev?.supportStyle ?? ''),
  };
}

/**
 * Serviço do Quarto & Diário — Mapa do Par, Captura 5s, Fios Abertos e Exportação/Exclusão por Pessoa
 * (Fase 20 — Fatia 1, itens 1–12, 33 e 40–46).
 * Todo conteúdo sensível é cifrado em repouso com a DEK da sessão do Diário Trancado.
 */
@Injectable()
export class RelationshipsService {
  constructor(
    private readonly vault: RelationshipVaultService,
    @InjectModel(RelationshipPerson.name)
    private readonly personModel: Model<RelationshipPerson>,
    @InjectModel(RelationshipNote.name)
    private readonly noteModel: Model<RelationshipNote>,
    @InjectModel(RelationshipThread.name)
    private readonly threadModel: Model<RelationshipThread>,
    @Optional()
    @InjectModel(RelationshipCareItem.name)
    private readonly careModel?: Model<RelationshipCareItem>,
    @Optional()
    @InjectModel(RelationshipDate.name)
    private readonly dateModel?: Model<RelationshipDate>,
    @Optional()
    @InjectModel(RelationshipGift.name)
    private readonly giftModel?: Model<RelationshipGift>,
    @Optional()
    @InjectModel(RelationshipDateIdea.name)
    private readonly dateIdeaModel?: Model<RelationshipDateIdea>,
    @Optional()
    @InjectModel(RelationshipProtectedBlock.name)
    private readonly protectedBlockModel?: Model<RelationshipProtectedBlock>,
    @Optional()
    @InjectModel(RelationshipMoment.name)
    private readonly momentModel?: Model<RelationshipMoment>,
    @Optional()
    @InjectModel(RelationshipReflection.name)
    private readonly reflectionModel?: Model<RelationshipReflection>,
    @Optional()
    @InjectModel(RelationshipAgreement.name)
    private readonly agreementModel?: Model<RelationshipAgreement>,
    @Optional()
    private readonly protectedWindows?: ProtectedWindowService,
    @Optional()
    private readonly commitments?: CommitmentsService,
  ) {}

  private decryptPersonDoc(dek: Buffer, doc: RelationshipPerson): PersonView {
    const payload = decryptPayload<PersonDecryptedPayload>(dek, doc.encryptedPayload);
    return {
      id: asId(doc._id),
      role: doc.role,
      isPrimaryPartner: doc.isPrimaryPartner === true,
      displayName: payload.displayName,
      nickname: payload.nickname ?? '',
      essentials: normalizeEssentials(payload.essentials),
      circle: (payload.circle ?? []).slice(),
      goals: (payload.goals ?? []).slice(),
      notesSummary: payload.notesSummary ?? '',
      checkInIntervalDays:
        typeof payload.checkInIntervalDays === 'number' ? payload.checkInIntervalDays : null,
      lastContactAt: payload.lastContactAt ?? null,
      lastTopic: payload.lastTopic ?? '',
      createdAt: asIso(doc.createdAt),
      updatedAt: asIso(doc.updatedAt),
    };
  }

  private decryptNoteDoc(dek: Buffer, doc: RelationshipNote, today: string): NoteView {
    const payload = decryptPayload<NoteDecryptedPayload>(dek, doc.encryptedPayload);
    const suggestion = doc.inInbox ? suggestNoteCategory(payload.text) : null;
    return {
      id: asId(doc._id),
      personId: doc.personId,
      inInbox: doc.inInbox === true,
      ...payload,
      needsReview: needsPeriodicReview(payload, today),
      suggestedCategory: suggestion?.category ?? null,
      suggestedReason: suggestion?.reason ?? null,
      createdAt: asIso(doc.createdAt),
      updatedAt: asIso(doc.updatedAt),
    };
  }

  private decryptThreadDoc(dek: Buffer, doc: RelationshipThread): ThreadView {
    const payload = decryptPayload<ThreadDecryptedPayload>(dek, doc.encryptedPayload);
    return {
      id: asId(doc._id),
      personId: doc.personId,
      kind: doc.kind,
      status: doc.status,
      remindAt: doc.remindAt ?? null,
      ...payload,
    };
  }

  // --------------------------------------------------------------------------- Pessoas e Mapa do Par (Itens 1–6)

  async listPeople(userId: string | undefined, vaultToken?: string): Promise<PersonView[]> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    const docs = await this.personModel
      .find({ userId: { $eq: uid } })
      .sort({ isPrimaryPartner: -1, createdAt: 1 })
      .lean()
      .exec();
    return docs.map((d) => this.decryptPersonDoc(dek, d as unknown as RelationshipPerson));
  }

  async createPerson(
    userId: string | undefined,
    vaultToken: string | undefined,
    dto: UpsertPersonDto,
  ): Promise<PersonView> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    const role = dto.role ?? 'partner';
    const isPrimaryPartner = dto.isPrimaryPartner ?? role === 'partner';

    const payload: PersonDecryptedPayload = {
      displayName: dto.displayName.trim(),
      nickname: (dto.nickname ?? '').trim(),
      essentials: normalizeEssentials(dto.essentials),
      circle: [],
      goals: [],
      notesSummary: (dto.notesSummary ?? '').trim(),
      checkInIntervalDays:
        dto.checkInIntervalDays !== undefined ? dto.checkInIntervalDays : role === 'partner' ? null : 21,
      lastContactAt: role === 'partner' ? null : await this.vault.today(uid),
      lastTopic: (dto.lastTopic ?? '').trim(),
    };

    const created = await this.personModel.create({
      userId: uid,
      role,
      isPrimaryPartner,
      encryptedPayload: encryptPayload(dek, payload),
    });
    return this.decryptPersonDoc(dek, created.toObject());
  }

  async updatePerson(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
    dto: UpsertPersonDto,
  ): Promise<PersonView> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');

    const doc = await this.personModel
      .findOne({ _id: { $eq: String(personId) }, userId: { $eq: uid } })
      .exec();
    if (!doc) throw new NotFoundException('Pessoa não encontrada no Diário.');

    const current = decryptPayload<PersonDecryptedPayload>(dek, doc.encryptedPayload);
    const next: PersonDecryptedPayload = {
      displayName: dto.displayName?.trim() || current.displayName,
      nickname: dto.nickname !== undefined ? dto.nickname.trim() : current.nickname,
      essentials: normalizeEssentials(dto.essentials, current.essentials),
      circle: current.circle ?? [],
      goals: current.goals ?? [],
      notesSummary:
        dto.notesSummary !== undefined ? dto.notesSummary.trim() : (current.notesSummary ?? ''),
      checkInIntervalDays:
        dto.checkInIntervalDays !== undefined
          ? dto.checkInIntervalDays
          : (current.checkInIntervalDays ?? null),
      lastContactAt: current.lastContactAt ?? null,
      lastTopic: dto.lastTopic !== undefined ? dto.lastTopic.trim() : (current.lastTopic ?? ''),
    };

    if (dto.role) doc.role = dto.role;
    if (typeof dto.isPrimaryPartner === 'boolean') doc.isPrimaryPartner = dto.isPrimaryPartner;
    doc.encryptedPayload = encryptPayload(dek, next);
    await doc.save();

    return this.decryptPersonDoc(dek, doc.toObject());
  }

  /** Registra que você mandou um oi hoje (Item 35), atualizando opcionalmente o último assunto. */
  async recordContactTouch(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
    dto: TouchPersonContactDto,
  ): Promise<PersonView> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');

    const doc = await this.personModel
      .findOne({ _id: { $eq: String(personId) }, userId: { $eq: uid } })
      .exec();
    if (!doc) throw new NotFoundException('Pessoa não encontrada no Diário.');

    const current = decryptPayload<PersonDecryptedPayload>(dek, doc.encryptedPayload);
    const next: PersonDecryptedPayload = {
      ...current,
      lastContactAt: await this.vault.today(uid),
      lastTopic: dto.lastTopic !== undefined ? dto.lastTopic.trim() : (current.lastTopic ?? ''),
    };
    doc.encryptedPayload = encryptPayload(dek, next);
    await doc.save();
    return this.decryptPersonDoc(dek, doc.toObject());
  }

  /**
   * "Pensei em você" (Item 35): sugere mandar um oi para família/amigos no intervalo escolhido,
   * com o último assunto e SEM jamais expor contador de dias em atraso.
   */
  async listThoughtOfYouSuggestions(
    userId: string | undefined,
    vaultToken: string | undefined,
    referenceDate?: string,
  ): Promise<ThoughtOfYouSuggestion[]> {
    const people = await this.listPeople(userId, vaultToken);
    const today =
      referenceDate && isDayKey(referenceDate) ? referenceDate : await this.vault.today(userId);
    const todayMs = Date.parse(`${today}T00:00:00Z`);

    return people
      .filter((p) => !p.isPrimaryPartner && typeof p.checkInIntervalDays === 'number')
      .filter((p) => {
        if (!p.lastContactAt) return true;
        const lastMs = Date.parse(`${p.lastContactAt}T00:00:00Z`);
        if (!Number.isFinite(lastMs)) return true;
        const elapsedDays = Math.floor((todayMs - lastMs) / 86_400_000);
        return elapsedDays >= (p.checkInIntervalDays as number);
      })
      .map((p) => ({
        personId: p.id,
        displayName: p.displayName,
        role: p.role,
        lastTopic: p.lastTopic ?? '',
        prompt: p.lastTopic
          ? `Que tal mandar um oi para ${p.displayName}? Último assunto: ${p.lastTopic}.`
          : `Que tal mandar um oi para ${p.displayName}?`,
      }));
  }

  /** Quem é quem: família e amigos dela (Item 5). */
  async upsertCircleMember(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
    dto: UpsertCircleMemberDto,
  ): Promise<PersonView> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');

    const doc = await this.personModel
      .findOne({ _id: { $eq: String(personId) }, userId: { $eq: uid } })
      .exec();
    if (!doc) throw new NotFoundException('Pessoa não encontrada no Diário.');

    const current = decryptPayload<PersonDecryptedPayload>(dek, doc.encryptedPayload);
    const now = new Date().toISOString();
    const list = (current.circle ?? []).slice();
    const entry: PersonCircleMember = {
      id: dto.id?.trim() || randomUUID().slice(0, 12),
      name: dto.name.trim(),
      relation: dto.relation.trim(),
      lastTopic: (dto.lastTopic ?? '').trim(),
      updatedAt: now,
    };

    const idx = list.findIndex((m) => m.id === entry.id);
    if (idx >= 0) list[idx] = entry;
    else list.push(entry);

    doc.encryptedPayload = encryptPayload(dek, { ...current, circle: list });
    await doc.save();
    return this.decryptPersonDoc(dek, doc.toObject());
  }

  async removeCircleMember(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
    memberId: string,
  ): Promise<PersonView> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');

    const doc = await this.personModel
      .findOne({ _id: { $eq: String(personId) }, userId: { $eq: uid } })
      .exec();
    if (!doc) throw new NotFoundException('Pessoa não encontrada no Diário.');

    const current = decryptPayload<PersonDecryptedPayload>(dek, doc.encryptedPayload);
    const nextCircle = (current.circle ?? []).filter((m) => m.id !== memberId);
    doc.encryptedPayload = encryptPayload(dek, { ...current, circle: nextCircle });
    await doc.save();
    return this.decryptPersonDoc(dek, doc.toObject());
  }

  /**
   * Objetivos dela: sem barra de progresso nem cobrança (Item 6).
   * Quando há próximo marco, cria/atualiza automaticamente um fio aberto ligado ao objetivo.
   */
  async upsertGoal(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
    dto: UpsertPersonGoalDto,
  ): Promise<{ person: PersonView; createdThread: ThreadView | null }> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');

    const doc = await this.personModel
      .findOne({ _id: { $eq: String(personId) }, userId: { $eq: uid } })
      .exec();
    if (!doc) throw new NotFoundException('Pessoa não encontrada no Diário.');

    const current = decryptPayload<PersonDecryptedPayload>(dek, doc.encryptedPayload);
    const goals = (current.goals ?? []).slice();
    const goalId = dto.id?.trim() || randomUUID().slice(0, 12);
    const prev = goals.find((g) => g.id === goalId);
    const nextMilestone = (dto.nextMilestone ?? '').trim();
    const milestoneDate = dto.milestoneDate && isDayKey(dto.milestoneDate) ? dto.milestoneDate : null;

    let linkedThreadId = prev?.linkedThreadId ?? null;
    let createdThread: ThreadView | null = null;
    // um marco novo volta a ser lembrado, mesmo que a pessoa já tenha perguntado do anterior
    const isNewMilestone =
      nextMilestone !== prev?.nextMilestone || milestoneDate !== prev?.milestoneDate;

    if (!nextMilestone) {
      await this.dropLinkedThread(uid, linkedThreadId);
      linkedThreadId = null;
    } else {
      const threadPayload: ThreadDecryptedPayload = {
        title: `${dto.title.trim()} — ${nextMilestone}`,
        details: (dto.howToSupport ?? '').trim(),
        targetDate: milestoneDate,
        followUpDate: milestoneDate,
        savedForHardDays: false,
        celebrationNote: '',
        createdAt: new Date().toISOString(),
      };
      if (linkedThreadId && isValidObjectId(linkedThreadId)) {
        const updated = await this.threadModel
          .findOneAndUpdate(
            { _id: { $eq: String(linkedThreadId) }, userId: { $eq: uid } },
            {
              $set: {
                remindAt: milestoneDate,
                encryptedPayload: encryptPayload(dek, threadPayload),
                ...(isNewMilestone ? { status: 'open' as const } : {}),
              },
            },
            { returnDocument: 'after' },
          )
          .lean()
          .exec();
        if (updated) createdThread = this.decryptThreadDoc(dek, updated);
      }
      if (!createdThread) {
        const created = await this.threadModel.create({
          userId: uid,
          personId: String(personId),
          kind: 'goal_milestone',
          status: 'open',
          remindAt: milestoneDate,
          encryptedPayload: encryptPayload(dek, threadPayload),
        });
        linkedThreadId = asId(created._id);
        createdThread = this.decryptThreadDoc(dek, created.toObject());
      }
    }

    const entry: PersonGoalItem = {
      id: goalId,
      title: dto.title.trim(),
      whyItMatters: (dto.whyItMatters ?? '').trim(),
      nextMilestone,
      milestoneDate,
      howToSupport: (dto.howToSupport ?? '').trim(),
      linkedThreadId,
      createdAt: prev?.createdAt ?? new Date().toISOString(),
    };

    const idx = goals.findIndex((g) => g.id === goalId);
    if (idx >= 0) goals[idx] = entry;
    else goals.push(entry);

    doc.encryptedPayload = encryptPayload(dek, { ...current, goals });
    await doc.save();

    return {
      person: this.decryptPersonDoc(dek, doc.toObject()),
      createdThread,
    };
  }

  /** O marco sai junto com o objetivo: sem isto, o lembrete dele continuaria chegando. */
  private async dropLinkedThread(uid: string, threadId: string | null | undefined): Promise<void> {
    if (!threadId || !isValidObjectId(threadId)) return;
    await this.threadModel.deleteOne({ _id: { $eq: String(threadId) }, userId: { $eq: uid } }).exec();
  }

  async removeGoal(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
    goalId: string,
  ): Promise<PersonView> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');

    const doc = await this.personModel
      .findOne({ _id: { $eq: String(personId) }, userId: { $eq: uid } })
      .exec();
    if (!doc) throw new NotFoundException('Pessoa não encontrada no Diário.');

    const current = decryptPayload<PersonDecryptedPayload>(dek, doc.encryptedPayload);
    doc.encryptedPayload = encryptPayload(dek, {
      ...current,
      goals: (current.goals ?? []).filter((g) => g.id !== goalId),
    });
    await doc.save();
    await this.dropLinkedThread(uid, current.goals?.find((g) => g.id === goalId)?.linkedThreadId);
    return this.decryptPersonDoc(dek, doc.toObject());
  }

  // --------------------------------------------------------------------------- Notas e Captura 5s (Itens 1–4, 7–8, 33)

  async listNotes(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
    filters: { q?: string; category?: string; inboxOnly?: boolean } = {},
  ): Promise<NoteView[]> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');

    const query: Record<string, unknown> = {
      userId: { $eq: uid },
      personId: { $eq: String(personId) },
    };
    if (filters.inboxOnly) query.inInbox = { $eq: true };

    const docs = await this.noteModel.find(query).sort({ createdAt: -1 }).lean().exec();
    const today = await this.vault.today(uid);
    let list = docs.map((d) => this.decryptNoteDoc(dek, d as unknown as RelationshipNote, today));

    if (filters.category && filters.category !== 'all') {
      list = list.filter((n) => n.category === filters.category);
    }
    if (filters.q?.trim()) {
      const needle = normalizeLookupText(filters.q.trim());
      list = list.filter((n) => normalizeLookupText(n.text).includes(needle));
    }
    return list;
  }

  async createNote(
    userId: string | undefined,
    vaultToken: string | undefined,
    dto: CreateRelationshipNoteDto,
  ): Promise<NoteWriteResult> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(dto.personId, 'ID da pessoa');

    const text = dto.text.trim();
    if (!text) throw new BadRequestException('Escreva a nota antes de salvar.');

    const inInbox = dto.inInbox ?? !dto.category;
    const category: NoteCategory = dto.category ?? (inInbox ? 'inbox' : 'general');
    const origin: NoteOrigin = dto.origin ?? 'she_told';
    const observedDate =
      dto.observedDate && isDayKey(dto.observedDate) ? dto.observedDate : await this.vault.today(uid);

    const payload: NoteDecryptedPayload = {
      text,
      category,
      origin,
      confirmed: origin !== 'guess',
      observedDate,
      lastReviewedAt: null,
      previousVersions: [],
    };

    const created = await this.noteModel.create({
      userId: uid,
      personId: String(dto.personId),
      inInbox,
      encryptedPayload: encryptPayload(dek, payload),
    });

    const safetyNotice = detectSafetyConcern(text);
    return {
      note: this.decryptNoteDoc(dek, created.toObject(), await this.vault.today(uid)),
      safetyNotice,
    };
  }

  async updateNote(
    userId: string | undefined,
    vaultToken: string | undefined,
    noteId: string,
    dto: UpdateRelationshipNoteDto,
  ): Promise<NoteWriteResult> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(noteId, 'ID da nota');

    const doc = await this.noteModel
      .findOne({ _id: { $eq: String(noteId) }, userId: { $eq: uid } })
      .exec();
    if (!doc) throw new NotFoundException('Nota não encontrada.');

    const current = decryptPayload<NoteDecryptedPayload>(dek, doc.encryptedPayload);
    const nowIso = new Date().toISOString();
    const nextText = dto.text !== undefined ? dto.text.trim() : current.text;
    const previousVersions = (current.previousVersions ?? []).slice();

    // Preserva o histórico sem apagar versões anteriores ao atualizar uma nota (Item 3).
    if (nextText !== current.text) {
      previousVersions.push({ text: current.text, updatedAt: nowIso });
    }

    const nextOrigin = dto.origin ?? current.origin;
    const nextConfirmed =
      dto.confirmed !== undefined ? dto.confirmed : nextOrigin === 'guess' ? current.confirmed : true;

    const nextPayload: NoteDecryptedPayload = {
      text: nextText,
      category: dto.category ?? current.category,
      origin: nextOrigin,
      confirmed: nextConfirmed,
      observedDate: current.observedDate,
      lastReviewedAt: dto.markReviewed ? nowIso : current.lastReviewedAt,
      previousVersions,
    };

    if (typeof dto.inInbox === 'boolean') {
      doc.inInbox = dto.inInbox;
    } else if (dto.category && dto.category !== 'inbox') {
      doc.inInbox = false;
    }
    doc.encryptedPayload = encryptPayload(dek, nextPayload);
    await doc.save();

    return {
      note: this.decryptNoteDoc(dek, doc.toObject(), await this.vault.today(uid)),
      safetyNotice: detectSafetyConcern(nextText),
    };
  }

  async removeNote(
    userId: string | undefined,
    vaultToken: string | undefined,
    noteId: string,
  ): Promise<{ deleted: true; id: string }> {
    const uid = userIdOr(userId);
    this.vault.requireDek(uid, vaultToken);
    assertObjectId(noteId, 'ID da nota');
    const res = await this.noteModel
      .deleteOne({ _id: { $eq: String(noteId) }, userId: { $eq: uid } })
      .exec();
    if (!res.deletedCount) throw new NotFoundException('Nota não encontrada.');
    return { deleted: true, id: noteId };
  }

  // --------------------------------------------------------------------------- Fios Abertos e Boas Notícias (Itens 9–12)

  async listThreads(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
    filters: { status?: string; kind?: string } = {},
  ): Promise<ThreadView[]> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');

    const query: Record<string, unknown> = {
      userId: { $eq: uid },
      personId: { $eq: String(personId) },
    };
    if (filters.status && filters.status !== 'all') query.status = { $eq: filters.status };
    if (filters.kind && filters.kind !== 'all') query.kind = { $eq: filters.kind };

    const docs = await this.threadModel.find(query).sort({ remindAt: 1, createdAt: -1 }).lean().exec();
    return docs.map((d) => this.decryptThreadDoc(dek, d as unknown as RelationshipThread));
  }

  async createThread(
    userId: string | undefined,
    vaultToken: string | undefined,
    dto: CreateRelationshipThreadDto,
  ): Promise<ThreadWriteResult> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(dto.personId, 'ID da pessoa');

    const kind: ThreadKind = dto.kind ?? 'event';
    const today = await this.vault.today(uid);
    const targetDate = dto.targetDate && isDayKey(dto.targetDate) ? dto.targetDate : null;
    const followUpDate =
      dto.followUpDate && isDayKey(dto.followUpDate)
        ? dto.followUpDate
        : defaultFollowUp(kind, targetDate ?? (kind === 'good_news' ? today : null));

    const payload: ThreadDecryptedPayload = {
      title: dto.title.trim(),
      details: (dto.details ?? '').trim(),
      targetDate,
      followUpDate,
      savedForHardDays: dto.savedForHardDays ?? kind === 'good_news',
      celebrationNote: (dto.celebrationNote ?? '').trim(),
      createdAt: new Date().toISOString(),
    };

    const created = await this.threadModel.create({
      userId: uid,
      personId: String(dto.personId),
      kind,
      status: 'open',
      remindAt: followUpDate,
      encryptedPayload: encryptPayload(dek, payload),
    });

    const safetyNotice = detectSafetyConcern(`${payload.title} ${payload.details}`);
    return {
      thread: this.decryptThreadDoc(dek, created.toObject()),
      safetyNotice,
    };
  }

  async updateThread(
    userId: string | undefined,
    vaultToken: string | undefined,
    threadId: string,
    dto: UpdateRelationshipThreadDto,
  ): Promise<ThreadWriteResult> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(threadId, 'ID do fio aberto');

    const doc = await this.threadModel
      .findOne({ _id: { $eq: String(threadId) }, userId: { $eq: uid } })
      .exec();
    if (!doc) throw new NotFoundException('Fio aberto não encontrado.');

    const current = decryptPayload<ThreadDecryptedPayload>(dek, doc.encryptedPayload);
    const nextPayload: ThreadDecryptedPayload = {
      ...current,
      title: dto.title !== undefined ? dto.title.trim() : current.title,
      details: dto.details !== undefined ? dto.details.trim() : current.details,
      targetDate: dto.targetDate !== undefined ? dto.targetDate : current.targetDate,
      followUpDate:
        dto.followUpDate !== undefined
          ? dto.followUpDate
          : dto.targetDate !== undefined && dto.targetDate !== current.targetDate
            ? defaultFollowUp(doc.kind, dto.targetDate)
            : current.followUpDate,
      savedForHardDays:
        dto.savedForHardDays !== undefined ? dto.savedForHardDays : current.savedForHardDays,
      celebrationNote:
        dto.celebrationNote !== undefined ? dto.celebrationNote.trim() : current.celebrationNote,
    };

    if (dto.status) doc.status = dto.status;
    doc.remindAt = nextPayload.followUpDate ?? nextPayload.targetDate;
    doc.encryptedPayload = encryptPayload(dek, nextPayload);
    await doc.save();

    return {
      thread: this.decryptThreadDoc(dek, doc.toObject()),
      safetyNotice: detectSafetyConcern(`${nextPayload.title} ${nextPayload.details}`),
    };
  }

  async removeThread(
    userId: string | undefined,
    vaultToken: string | undefined,
    threadId: string,
  ): Promise<{ deleted: true; id: string }> {
    const uid = userIdOr(userId);
    this.vault.requireDek(uid, vaultToken);
    assertObjectId(threadId, 'ID do fio aberto');
    const res = await this.threadModel
      .deleteOne({ _id: { $eq: String(threadId) }, userId: { $eq: uid } })
      .exec();
    if (!res.deletedCount) throw new NotFoundException('Fio aberto não encontrado.');
    return { deleted: true, id: threadId };
  }

  // --------------------------------------------------------------------------- Exportação e Exclusão por Pessoa (Item 45)

  async exportPersonData(userId: string | undefined, vaultToken: string | undefined, personId: string) {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');

    const personDoc = await this.personModel
      .findOne({ _id: { $eq: String(personId) }, userId: { $eq: uid } })
      .lean()
      .exec();
    if (!personDoc) throw new NotFoundException('Pessoa não encontrada no Diário.');

    const [
      notes,
      threads,
      careDocs,
      dateDocs,
      giftDocs,
      dateIdeaDocs,
      protectedBlockDocs,
      momentDocs,
      reflectionDocs,
      agreementDocs,
    ] = await Promise.all([
      this.listNotes(uid, vaultToken, personId),
      this.listThreads(uid, vaultToken, personId),
      this.careModel
        ? this.careModel
            .find({ userId: { $eq: uid }, personId: { $eq: String(personId) } })
            .lean()
            .exec()
        : Promise.resolve([]),
      this.dateModel
        ? this.dateModel
            .find({ userId: { $eq: uid }, personId: { $eq: String(personId) } })
            .lean()
            .exec()
        : Promise.resolve([]),
      this.giftModel
        ? this.giftModel
            .find({ userId: { $eq: uid }, personId: { $eq: String(personId) } })
            .lean()
            .exec()
        : Promise.resolve([]),
      this.dateIdeaModel
        ? this.dateIdeaModel
            .find({ userId: { $eq: uid }, personId: { $eq: String(personId) } })
            .lean()
            .exec()
        : Promise.resolve([]),
      this.protectedBlockModel
        ? this.protectedBlockModel
            .find({ userId: { $eq: uid }, personId: { $eq: String(personId) } })
            .lean()
            .exec()
        : Promise.resolve([]),
      this.momentModel
        ? this.momentModel
            .find({ userId: { $eq: uid }, personId: { $eq: String(personId) } })
            .lean()
            .exec()
        : Promise.resolve([]),
      this.reflectionModel
        ? this.reflectionModel
            .find({ userId: { $eq: uid }, personId: { $eq: String(personId) } })
            .lean()
            .exec()
        : Promise.resolve([]),
      this.agreementModel
        ? this.agreementModel
            .find({ userId: { $eq: uid }, personId: { $eq: String(personId) } })
            .lean()
            .exec()
        : Promise.resolve([]),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      domain: 'relationships',
      person: this.decryptPersonDoc(dek, personDoc),
      notes,
      threads,
      careItems: careDocs.map((d) => ({
        id: asId(d._id),
        kind: d.kind,
        status: d.status,
        ...decryptPayload<Record<string, unknown>>(dek, d.encryptedPayload),
      })),
      dates: dateDocs.map((d) => ({
        id: asId(d._id),
        ...decryptPayload<Record<string, unknown>>(dek, d.encryptedPayload),
      })),
      gifts: giftDocs.map((d) => ({
        id: asId(d._id),
        kind: d.kind,
        origin: d.origin,
        status: d.status,
        ...decryptPayload<Record<string, unknown>>(dek, d.encryptedPayload),
      })),
      dateIdeas: dateIdeaDocs.map((d) => ({
        id: asId(d._id),
        tried: d.tried,
        wantToRepeat: d.wantToRepeat,
        ...decryptPayload<Record<string, unknown>>(dek, d.encryptedPayload),
      })),
      protectedBlocks: protectedBlockDocs.map((d) => ({
        id: asId(d._id),
        date: d.date,
        startMinute: d.startMinute,
        durationMinutes: d.durationMinutes,
        status: d.status,
        ...decryptPayload<Record<string, unknown>>(dek, d.encryptedPayload),
      })),
      moments: momentDocs.map((d) => ({
        id: asId(d._id),
        date: d.date,
        hasPhoto: d.hasPhoto,
        ...decryptPayload<Record<string, unknown>>(dek, d.encryptedPayload),
      })),
      reflections: reflectionDocs.map((d) => ({
        id: asId(d._id),
        kind: d.kind,
        date: d.date,
        ...decryptPayload<Record<string, unknown>>(dek, d.encryptedPayload),
      })),
      agreements: agreementDocs.map((d) => ({
        id: asId(d._id),
        status: d.status,
        reviewDate: d.reviewDate,
        ...decryptPayload<Record<string, unknown>>(dek, d.encryptedPayload),
      })),
    };
  }

  private async deleteOptionalPersonDocs(
    uid: string,
    personId: string,
  ): Promise<Record<string, number>> {
    type OwnedByPerson = { personId: string; userId: string };
    const entries: Array<[string, Model<OwnedByPerson> | undefined]> = [
      ['careItems', this.careModel],
      ['dates', this.dateModel],
      ['gifts', this.giftModel],
      ['dateIdeas', this.dateIdeaModel],
      ['protectedBlocks', this.protectedBlockModel],
      ['moments', this.momentModel],
      ['reflections', this.reflectionModel],
      ['agreements', this.agreementModel],
    ];
    const counts: Record<string, number> = {};
    await Promise.all(
      entries.map(async ([key, model]) => {
        if (!model) return;
        const res = await model
          .deleteMany({ personId: { $eq: String(personId) }, userId: { $eq: uid } })
          .exec();
        counts[key] = res.deletedCount ?? 0;
      }),
    );
    return counts;
  }

  async deletePersonCompletely(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
  ) {
    const uid = userIdOr(userId);
    this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');

    const [existingBlocks, existingCare] = await Promise.all([
      this.protectedBlockModel
        ? this.protectedBlockModel
            .find({ personId: { $eq: String(personId) }, userId: { $eq: uid } })
            .select('_id routineCommitmentId')
            .lean()
            .exec()
        : Promise.resolve([]),
      this.careModel
        ? this.careModel
            .find({ personId: { $eq: String(personId) }, userId: { $eq: uid } })
            .select('routineCommitmentId')
            .lean()
            .exec()
        : Promise.resolve([]),
    ]);

    const [personRes, notesRes, threadsRes, optionalCounts] = await Promise.all([
      this.personModel.deleteOne({ _id: { $eq: String(personId) }, userId: { $eq: uid } }).exec(),
      this.noteModel.deleteMany({ personId: { $eq: String(personId) }, userId: { $eq: uid } }).exec(),
      this.threadModel.deleteMany({ personId: { $eq: String(personId) }, userId: { $eq: uid } }).exec(),
      this.deleteOptionalPersonDocs(uid, personId),
    ]);
    if (!personRes.deletedCount) throw new NotFoundException('Pessoa não encontrada no Diário.');

    const commitmentIds = new Set<string>();
    for (const blk of existingBlocks) {
      await this.protectedWindows?.removeBySource(uid, asId(blk._id)).catch(() => undefined);
      if (blk.routineCommitmentId) commitmentIds.add(blk.routineCommitmentId);
    }
    for (const care of existingCare) {
      if (care.routineCommitmentId) commitmentIds.add(care.routineCommitmentId);
    }
    if (this.commitments) {
      for (const commitmentId of commitmentIds) {
        await this.commitments.remove(uid, commitmentId).catch(() => undefined);
      }
    }

    return {
      deleted: true,
      personId,
      counts: {
        notes: notesRes.deletedCount ?? 0,
        threads: threadsRes.deletedCount ?? 0,
        ...optionalCounts,
      },
    };
  }
}
