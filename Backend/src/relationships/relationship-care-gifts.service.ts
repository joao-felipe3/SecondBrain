import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { CommitmentsService } from '../routine/commitments/commitments.service';
import { isDayKey } from '../routine/routine.util';
import { userIdOr } from '../shared/user/default-user';
import type {
  CreateCareItemDto,
  CreateGiftDto,
  CreateImportantDateDto,
  HelpOutcome,
  UpdateCareItemDto,
  UpdateGiftDto,
  UpdateImportantDateDto,
} from './relationship-care-gifts.dto';
import {
  computeGiftTimeline,
  computeRemindDays,
  computeStaggeredDateSchedule,
  DEFAULT_DATE_LEAD_DAYS,
  needsMoreRemindDays,
  normalizeLeadDays,
  pickOffDateTreatSuggestion,
  sortGiftIdeas,
  type GiftTimelinePlan,
  type OffDateTreatCandidate,
  type OffDateTreatSuggestion,
  type StaggeredDateSchedule,
} from './relationship-care-gifts.rules';
import { careRemindDays } from './relationship-due.rules';
import { RelationshipVaultService } from './relationship-vault.service';
import { detectSafetyConcern } from './relationships.rules';
import type { NoteDecryptedPayload, SafetySupportNotice } from './relationships.types';
import {
  RelationshipCareItem,
  type CareItemKind,
  type CareItemStatus,
} from './schemas/relationship-care-item.schema';
import { RelationshipDate } from './schemas/relationship-date.schema';
import {
  RelationshipGift,
  type GiftKind,
  type GiftOrigin,
  type GiftStatus,
} from './schemas/relationship-gift.schema';
import { RelationshipNote } from './schemas/relationship-note.schema';
import { decryptPayload, encryptPayload } from './vault-crypto.util';

interface CareItemPayload {
  title: string;
  heavyPeriodLabel: string;
  scheduledDate: string | null;
  startMinute: number;
  durationMinutes: number;
  helped: HelpOutcome | null;
  thanked: boolean;
  thankedAt: string | null;
  reflectionNote: string;
  reusedFromId: string | null;
  createdAt: string;
}

interface ImportantDatePayload {
  title: string;
  monthDay: string | null;
  exactDate: string | null;
  recurringYearly: boolean;
  leadDays: number[];
  notes: string;
  createdAt: string;
}

interface GiftPayload {
  title: string;
  linkedNoteId: string | null;
  linkedNotePreview: string;
  priceBrl: number | null;
  budgetBrl: number | null;
  url: string;
  deliveryLeadDays: number;
  targetDate: string | null;
  occasionTitle: string;
  buyByDate: string | null;
  wrapByDate: string | null;
  deliverByDate: string | null;
  experienceDate: string | null;
  reservationInfo: string;
  validUntil: string | null;
  givenAt: string | null;
  reactionNote: string;
  notes: string;
  createdAt: string;
}

export interface CareItemView extends CareItemPayload {
  id: string;
  personId: string;
  kind: CareItemKind;
  status: CareItemStatus;
  routineCommitmentId: string | null;
}

export interface ImportantDateView extends ImportantDatePayload {
  id: string;
  personId: string;
  schedule: StaggeredDateSchedule;
}

export interface GiftView extends GiftPayload {
  id: string;
  personId: string;
  kind: GiftKind;
  origin: GiftOrigin;
  status: GiftStatus;
  timeline: GiftTimelinePlan;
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

/**
 * Cuidado no dia a dia (Ajuda discreta + Gratidão específica), Datas importantes escalonadas
 * e Banco de Presentes (Fase 20 — Fatia 2, itens 13–21 e 46).
 */
@Injectable()
export class RelationshipCareGiftsService {
  constructor(
    private readonly vault: RelationshipVaultService,
    @InjectModel(RelationshipCareItem.name)
    private readonly careModel: Model<RelationshipCareItem>,
    @InjectModel(RelationshipDate.name)
    private readonly dateModel: Model<RelationshipDate>,
    @InjectModel(RelationshipGift.name)
    private readonly giftModel: Model<RelationshipGift>,
    @InjectModel(RelationshipNote.name)
    private readonly noteModel: Model<RelationshipNote>,
    @Optional() private readonly commitments?: CommitmentsService,
  ) {}

  private decryptCare(dek: Buffer, doc: RelationshipCareItem): CareItemView {
    const payload = decryptPayload<CareItemPayload>(dek, doc.encryptedPayload);
    return {
      id: asId(doc._id),
      personId: doc.personId,
      kind: doc.kind,
      status: doc.status,
      routineCommitmentId: doc.routineCommitmentId ?? null,
      ...payload,
    };
  }

  private decryptDate(dek: Buffer, doc: RelationshipDate, today: string): ImportantDateView {
    const payload = decryptPayload<ImportantDatePayload>(dek, doc.encryptedPayload);
    return {
      id: asId(doc._id),
      personId: doc.personId,
      ...payload,
      schedule: computeStaggeredDateSchedule(payload, today),
    };
  }

  private decryptGift(dek: Buffer, doc: RelationshipGift, today: string): GiftView {
    const payload = decryptPayload<GiftPayload>(dek, doc.encryptedPayload);
    return {
      id: asId(doc._id),
      personId: doc.personId,
      kind: doc.kind,
      origin: doc.origin,
      status: doc.status,
      ...payload,
      timeline: computeGiftTimeline(
        {
          targetDate: payload.targetDate,
          deliveryLeadDays: payload.deliveryLeadDays,
          status: doc.status,
          buyByDate: payload.buyByDate,
          wrapByDate: payload.wrapByDate,
          deliverByDate: payload.deliverByDate,
        },
        today,
      ),
    };
  }

  /** Reserva na Rotina Invisível apenas com "Reservado", nunca revelando nome ou motivo (Item 46). */
  private async reserveGenericSlot(
    uid: string,
    date: string,
    startMinute: number,
    durationMinutes: number,
    existingCommitmentId?: string | null,
  ): Promise<string | null> {
    if (!this.commitments || !isDayKey(date)) return existingCommitmentId ?? null;
    const payload = { name: 'Reservado', date, startMinute, durationMinutes };
    if (existingCommitmentId) {
      try {
        return (await this.commitments.update(uid, existingCommitmentId, payload)).id;
      } catch {
        return (await this.commitments.create(uid, payload)).id;
      }
    }
    return (await this.commitments.create(uid, payload)).id;
  }

  // --------------------------------------------------------------------------- Itens 13 e 14: Cuidado no dia a dia

  async listCareItems(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
    kind?: CareItemKind,
  ): Promise<{ items: CareItemView[]; pastHelpfulIdeas: string[] }> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');

    const query: Record<string, unknown> = {
      userId: { $eq: uid },
      personId: { $eq: String(personId) },
    };
    if (kind) query.kind = { $eq: kind };

    const docs = await this.careModel.find(query).sort({ createdAt: -1 }).lean().exec();
    const items = docs.map((d) => this.decryptCare(dek, d as unknown as RelationshipCareItem));

    const seen = new Set<string>();
    const pastHelpfulIdeas: string[] = [];
    for (const item of items) {
      if (item.kind !== 'discreet_help') continue;
      // só volta como ideia o que a pessoa disse que ajudou
      if (item.helped !== 'yes' && item.helped !== 'partial') continue;
      const key = item.title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      pastHelpfulIdeas.push(item.title);
      if (pastHelpfulIdeas.length >= 8) break;
    }

    return { items, pastHelpfulIdeas };
  }

  async createCareItem(
    userId: string | undefined,
    vaultToken: string | undefined,
    dto: CreateCareItemDto,
  ): Promise<{ item: CareItemView; safetyNotice: SafetySupportNotice }> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(dto.personId, 'ID da pessoa');

    const title = dto.title.trim();
    const scheduledDate = dto.scheduledDate && isDayKey(dto.scheduledDate) ? dto.scheduledDate : null;
    const startMinute = dto.startMinute ?? 19 * 60;
    const durationMinutes = dto.durationMinutes ?? 45;

    let routineCommitmentId: string | null = null;
    if (dto.kind === 'discreet_help' && dto.reserveInRoutine && scheduledDate) {
      routineCommitmentId = await this.reserveGenericSlot(
        uid,
        scheduledDate,
        startMinute,
        durationMinutes,
      );
    }

    const payload: CareItemPayload = {
      title,
      heavyPeriodLabel: (dto.heavyPeriodLabel ?? '').trim(),
      scheduledDate,
      startMinute,
      durationMinutes,
      helped: null,
      thanked: false,
      thankedAt: null,
      reflectionNote: '',
      reusedFromId: dto.reusedFromId ?? null,
      createdAt: new Date().toISOString(),
    };

    const status: CareItemStatus = dto.kind === 'gratitude' ? 'done' : 'planned';
    const created = await this.careModel.create({
      userId: uid,
      personId: String(dto.personId),
      kind: dto.kind,
      status,
      scheduledDate,
      remindDays: careRemindDays({ kind: dto.kind, status, scheduledDate }),
      routineCommitmentId,
      encryptedPayload: encryptPayload(dek, payload),
    });

    const safetyNotice = detectSafetyConcern(`${title} ${payload.heavyPeriodLabel}`);
    return { item: this.decryptCare(dek, created.toObject()), safetyNotice };
  }

  async updateCareItem(
    userId: string | undefined,
    vaultToken: string | undefined,
    id: string,
    dto: UpdateCareItemDto,
  ): Promise<CareItemView> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(id, 'ID do cuidado');

    const doc = await this.careModel.findOne({ _id: { $eq: String(id) }, userId: { $eq: uid } }).exec();
    if (!doc) throw new NotFoundException('Registro de cuidado não encontrado.');

    const current = decryptPayload<CareItemPayload>(dek, doc.encryptedPayload);
    const nextDate =
      dto.scheduledDate !== undefined
        ? dto.scheduledDate && isDayKey(dto.scheduledDate)
          ? dto.scheduledDate
          : null
        : current.scheduledDate;
    const nextStart = dto.startMinute ?? current.startMinute;
    const nextDuration = dto.durationMinutes ?? current.durationMinutes;

    const moved =
      nextDate !== current.scheduledDate ||
      nextStart !== current.startMinute ||
      nextDuration !== current.durationMinutes;
    const reserve = dto.reserveInRoutine ?? Boolean(doc.routineCommitmentId && moved);
    if (doc.routineCommitmentId && (dto.reserveInRoutine === false || !nextDate)) {
      await this.commitments?.remove(uid, doc.routineCommitmentId).catch(() => undefined);
      doc.routineCommitmentId = null;
    } else if (doc.kind === 'discreet_help' && reserve && nextDate) {
      doc.routineCommitmentId = await this.reserveGenericSlot(
        uid,
        nextDate,
        nextStart,
        nextDuration,
        doc.routineCommitmentId,
      );
    }

    const nextPayload: CareItemPayload = {
      ...current,
      scheduledDate: nextDate,
      startMinute: nextStart,
      durationMinutes: nextDuration,
      helped: dto.helped !== undefined ? dto.helped : current.helped,
      thanked: dto.thanked !== undefined ? dto.thanked : current.thanked,
      thankedAt:
        dto.thanked === true
          ? (current.thankedAt ?? new Date().toISOString())
          : dto.thanked === false
            ? null
            : current.thankedAt,
      reflectionNote:
        dto.reflectionNote !== undefined ? dto.reflectionNote.trim() : current.reflectionNote,
    };

    if (dto.status) doc.status = dto.status;
    else if (dto.helped) doc.status = 'done';
    doc.scheduledDate = nextDate;
    doc.remindDays = careRemindDays({ kind: doc.kind, status: doc.status, scheduledDate: nextDate });
    doc.encryptedPayload = encryptPayload(dek, nextPayload);
    await doc.save();

    return this.decryptCare(dek, doc.toObject());
  }

  async removeCareItem(
    userId: string | undefined,
    vaultToken: string | undefined,
    id: string,
  ): Promise<{ deleted: true; id: string }> {
    const uid = userIdOr(userId);
    this.vault.requireDek(uid, vaultToken);
    assertObjectId(id, 'ID do cuidado');
    const doc = await this.careModel
      .findOneAndDelete({ _id: { $eq: String(id) }, userId: { $eq: uid } })
      .lean()
      .exec();
    if (!doc) throw new NotFoundException('Registro de cuidado não encontrado.');
    if (doc.routineCommitmentId && this.commitments) {
      await this.commitments.remove(uid, doc.routineCommitmentId).catch(() => undefined);
    }
    return { deleted: true, id };
  }

  // --------------------------------------------------------------------------- Item 15: Datas importantes

  async listDates(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
  ): Promise<ImportantDateView[]> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');

    const docs = await this.dateModel
      .find({ userId: { $eq: uid }, personId: { $eq: String(personId) } })
      .lean()
      .exec();
    const today = await this.vault.today(uid);
    const dates = docs.map((d) => this.decryptDate(dek, d as unknown as RelationshipDate, today));
    for (const [i, doc] of docs.entries()) {
      if (!needsMoreRemindDays(doc.remindDays, dates[i], today)) continue;
      const remindDays = computeRemindDays(dates[i], today);
      await this.dateModel
        .updateOne({ _id: { $eq: dates[i].id }, userId: { $eq: uid } }, { $set: { remindDays } })
        .exec();
    }
    return dates.sort((a, b) => a.schedule.daysUntil - b.schedule.daysUntil);
  }

  async createDate(
    userId: string | undefined,
    vaultToken: string | undefined,
    dto: CreateImportantDateDto,
  ): Promise<ImportantDateView> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(dto.personId, 'ID da pessoa');

    if (!dto.monthDay && !dto.exactDate) {
      throw new BadRequestException('Informe a data (mês/dia ou data completa).');
    }

    const recurringYearly = dto.recurringYearly !== false;
    const payload: ImportantDatePayload = {
      title: dto.title.trim(),
      monthDay: dto.monthDay ?? (dto.exactDate ? dto.exactDate.slice(5, 10) : null),
      exactDate: dto.exactDate ?? null,
      recurringYearly,
      leadDays: normalizeLeadDays(dto.leadDays ?? [...DEFAULT_DATE_LEAD_DAYS]),
      notes: (dto.notes ?? '').trim(),
      createdAt: new Date().toISOString(),
    };

    const today = await this.vault.today(uid);
    const schedule = computeStaggeredDateSchedule(payload, today);
    const created = await this.dateModel.create({
      userId: uid,
      personId: String(dto.personId),
      nextRemindAt: schedule.nextRemindAt,
      remindDays: computeRemindDays(payload, today),
      encryptedPayload: encryptPayload(dek, payload),
    });

    return this.decryptDate(dek, created.toObject(), today);
  }

  async updateDate(
    userId: string | undefined,
    vaultToken: string | undefined,
    id: string,
    dto: UpdateImportantDateDto,
  ): Promise<ImportantDateView> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(id, 'ID da data');

    const doc = await this.dateModel.findOne({ _id: { $eq: String(id) }, userId: { $eq: uid } }).exec();
    if (!doc) throw new NotFoundException('Data importante não encontrada.');

    const current = decryptPayload<ImportantDatePayload>(dek, doc.encryptedPayload);
    const nextPayload: ImportantDatePayload = {
      ...current,
      title: dto.title !== undefined ? dto.title.trim() : current.title,
      monthDay: dto.monthDay !== undefined ? dto.monthDay : current.monthDay,
      exactDate: dto.exactDate !== undefined ? dto.exactDate : current.exactDate,
      recurringYearly: dto.recurringYearly !== undefined ? dto.recurringYearly : current.recurringYearly,
      leadDays: dto.leadDays !== undefined ? normalizeLeadDays(dto.leadDays) : current.leadDays,
      notes: dto.notes !== undefined ? dto.notes.trim() : current.notes,
    };

    const today = await this.vault.today(uid);
    const schedule = computeStaggeredDateSchedule(nextPayload, today);
    doc.nextRemindAt = schedule.nextRemindAt;
    doc.remindDays = computeRemindDays(nextPayload, today);
    doc.encryptedPayload = encryptPayload(dek, nextPayload);
    await doc.save();

    return this.decryptDate(dek, doc.toObject(), today);
  }

  async removeDate(
    userId: string | undefined,
    vaultToken: string | undefined,
    id: string,
  ): Promise<{ deleted: true; id: string }> {
    const uid = userIdOr(userId);
    this.vault.requireDek(uid, vaultToken);
    assertObjectId(id, 'ID da data');
    const res = await this.dateModel
      .deleteOne({ _id: { $eq: String(id) }, userId: { $eq: uid } })
      .exec();
    if (!res.deletedCount) throw new NotFoundException('Data importante não encontrada.');
    return { deleted: true, id };
  }

  // --------------------------------------------------------------------------- Itens 16–21: Presentes & Mimo fora de data

  async listGifts(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
  ): Promise<{ ideas: GiftView[]; history: GiftView[] }> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');

    const docs = await this.giftModel
      .find({ userId: { $eq: uid }, personId: { $eq: String(personId) } })
      .lean()
      .exec();
    const today = await this.vault.today(uid);
    const all = sortGiftIdeas(
      docs.map((d) => this.decryptGift(dek, d as unknown as RelationshipGift, today)),
    );

    return {
      ideas: all.filter((g) => g.status !== 'given'),
      history: all.filter((g) => g.status === 'given'),
    };
  }

  async createGift(
    userId: string | undefined,
    vaultToken: string | undefined,
    dto: CreateGiftDto,
  ): Promise<GiftView> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(dto.personId, 'ID da pessoa');

    const kind: GiftKind = dto.kind ?? 'item';
    const origin: GiftOrigin = dto.origin ?? 'my_idea';
    const targetDate = dto.targetDate && isDayKey(dto.targetDate) ? dto.targetDate : null;
    const deliveryLeadDays = dto.deliveryLeadDays ?? (kind === 'experience' ? 0 : 7);
    const today = await this.vault.today(uid);
    const timeline = computeGiftTimeline(
      { targetDate, deliveryLeadDays, status: targetDate ? 'planned' : 'idea' },
      today,
    );

    const payload: GiftPayload = {
      title: dto.title.trim(),
      linkedNoteId: dto.linkedNoteId ?? null,
      linkedNotePreview: (dto.linkedNotePreview ?? '').trim(),
      priceBrl: typeof dto.priceBrl === 'number' ? dto.priceBrl : null,
      budgetBrl: typeof dto.budgetBrl === 'number' ? dto.budgetBrl : null,
      url: (dto.url ?? '').trim(),
      deliveryLeadDays,
      targetDate,
      occasionTitle: (dto.occasionTitle ?? '').trim(),
      buyByDate: timeline.buyByDate,
      wrapByDate: timeline.wrapByDate,
      deliverByDate: timeline.deliverByDate,
      experienceDate: dto.experienceDate && isDayKey(dto.experienceDate) ? dto.experienceDate : null,
      reservationInfo: (dto.reservationInfo ?? '').trim(),
      validUntil: dto.validUntil && isDayKey(dto.validUntil) ? dto.validUntil : null,
      givenAt: null,
      reactionNote: '',
      notes: (dto.notes ?? '').trim(),
      createdAt: new Date().toISOString(),
    };

    const status: GiftStatus = targetDate ? 'planned' : 'idea';
    const created = await this.giftModel.create({
      userId: uid,
      personId: String(dto.personId),
      kind,
      origin,
      status,
      orderDeadlineAt: timeline.buyByDate,
      encryptedPayload: encryptPayload(dek, payload),
    });

    return this.decryptGift(dek, created.toObject(), today);
  }

  async updateGift(
    userId: string | undefined,
    vaultToken: string | undefined,
    id: string,
    dto: UpdateGiftDto,
  ): Promise<GiftView> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(id, 'ID do presente');

    const doc = await this.giftModel.findOne({ _id: { $eq: String(id) }, userId: { $eq: uid } }).exec();
    if (!doc) throw new NotFoundException('Presente não encontrado.');

    const current = decryptPayload<GiftPayload>(dek, doc.encryptedPayload);
    const nextStatus = dto.status ?? doc.status;
    const nextTargetDate = dto.targetDate !== undefined ? dto.targetDate : current.targetDate;
    const nextLead = dto.deliveryLeadDays ?? current.deliveryLeadDays;
    // mudou a data ou o prazo de entrega: os prazos antigos não valem mais, e só fica o que veio agora
    const replan = nextTargetDate !== current.targetDate || nextLead !== current.deliveryLeadDays;
    const kept = replan ? { buyByDate: null, wrapByDate: null, deliverByDate: null } : current;
    const today = await this.vault.today(uid);
    const timeline = computeGiftTimeline(
      {
        targetDate: nextTargetDate,
        deliveryLeadDays: nextLead,
        status: nextStatus,
        buyByDate: dto.buyByDate !== undefined ? dto.buyByDate : kept.buyByDate,
        wrapByDate: dto.wrapByDate !== undefined ? dto.wrapByDate : kept.wrapByDate,
        deliverByDate: dto.deliverByDate !== undefined ? dto.deliverByDate : kept.deliverByDate,
      },
      today,
    );

    const nextPayload: GiftPayload = {
      ...current,
      title: dto.title !== undefined ? dto.title.trim() : current.title,
      priceBrl: dto.priceBrl !== undefined ? dto.priceBrl : current.priceBrl,
      budgetBrl: dto.budgetBrl !== undefined ? dto.budgetBrl : current.budgetBrl,
      url: dto.url !== undefined ? dto.url.trim() : current.url,
      deliveryLeadDays: nextLead,
      targetDate: nextTargetDate,
      buyByDate: timeline.buyByDate,
      wrapByDate: timeline.wrapByDate,
      deliverByDate: timeline.deliverByDate,
      experienceDate: dto.experienceDate !== undefined ? dto.experienceDate : current.experienceDate,
      reservationInfo:
        dto.reservationInfo !== undefined ? dto.reservationInfo.trim() : current.reservationInfo,
      validUntil: dto.validUntil !== undefined ? dto.validUntil : current.validUntil,
      givenAt:
        dto.givenAt !== undefined
          ? dto.givenAt
          : nextStatus === 'given'
            ? (current.givenAt ?? today)
            : current.givenAt,
      reactionNote: dto.reactionNote !== undefined ? dto.reactionNote.trim() : current.reactionNote,
      notes: dto.notes !== undefined ? dto.notes.trim() : current.notes,
    };

    if (dto.kind) doc.kind = dto.kind;
    if (dto.origin) doc.origin = dto.origin;
    doc.status = nextStatus;
    doc.orderDeadlineAt = nextStatus === 'given' ? null : timeline.buyByDate;
    doc.encryptedPayload = encryptPayload(dek, nextPayload);
    await doc.save();

    return this.decryptGift(dek, doc.toObject(), today);
  }

  async removeGift(
    userId: string | undefined,
    vaultToken: string | undefined,
    id: string,
  ): Promise<{ deleted: true; id: string }> {
    const uid = userIdOr(userId);
    this.vault.requireDek(uid, vaultToken);
    assertObjectId(id, 'ID do presente');
    const res = await this.giftModel
      .deleteOne({ _id: { $eq: String(id) }, userId: { $eq: uid } })
      .exec();
    if (!res.deletedCount) throw new NotFoundException('Presente não encontrado.');
    return { deleted: true, id };
  }

  /** Mimo fora de data (Item 21): sugestão ocasional tirada das notas/ideias, sem frequência fixa nem contador. */
  async getOffDateTreat(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
    forcePreview = false,
  ): Promise<OffDateTreatSuggestion> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');

    const status = await this.vault.getStatus(uid, vaultToken);
    if (!status.offDateTreatsEnabled) {
      return { enabled: false, suggestion: null };
    }

    const [noteDocs, giftDocs] = await Promise.all([
      this.noteModel
        .find({ userId: { $eq: uid }, personId: { $eq: String(personId) } })
        .lean()
        .exec(),
      this.giftModel
        .find({
          userId: { $eq: uid },
          personId: { $eq: String(personId) },
          status: { $eq: 'idea' },
        })
        .lean()
        .exec(),
    ]);

    const candidates: OffDateTreatCandidate[] = [];
    for (const d of noteDocs) {
      const n = decryptPayload<NoteDecryptedPayload>(
        dek,
        (d as unknown as RelationshipNote).encryptedPayload,
      );
      if (n.confirmed && (n.category === 'likes' || n.category === 'places')) {
        candidates.push({
          sourceKind: 'note',
          sourceId: asId(d._id),
          title: n.text,
          hint: 'Tirado de uma nota confirmada do mapa dela.',
        });
      }
    }
    for (const d of giftDocs) {
      const g = decryptPayload<GiftPayload>(dek, (d as unknown as RelationshipGift).encryptedPayload);
      candidates.push({
        sourceKind: 'gift',
        sourceId: asId(d._id),
        title: g.title,
        hint: 'Uma ideia que você já guardou no banco de presentes.',
      });
    }

    return pickOffDateTreatSuggestion({
      enabled: true,
      seedKey: `${uid}:${personId}`,
      todayKey: await this.vault.today(uid),
      candidates,
      forcePreview,
    });
  }
}
