import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import {
  EnergyReaderService,
  NEUTRAL_ENERGY_FALLBACK,
} from '../gamification/services/energy-reader.service';
import { CommitmentsService } from '../routine/commitments/commitments.service';
import { RoutineService } from '../routine/routine.service';
import { addDays } from '../routine/routine.util';
import { ProtectedWindowService } from '../shared/protected-window/protected-window.service';
import { userIdOr } from '../shared/user/default-user';
import type {
  CreateDateIdeaDto,
  CreateProtectedBlockDto,
  UpdateDateIdeaDto,
  UpdateProtectedBlockDto,
} from './relationship-dates-time.dto';
import {
  computeProtectedWindowBounds,
  evaluateNextWeekSpace,
  firstOnWeekday,
  mapHeroEnergyToLevel,
  spanWithTravel,
  suggestDateIdeas,
  type DateIdeaView,
  type DateSuggestionContext,
  type DateSuggestionItem,
  type NextWeekDaySummary,
  type NextWeekSpaceWarning,
} from './relationship-dates-time.rules';
import { reservationRemindDays } from './relationship-due.rules';
import { RelationshipVaultService } from './relationship-vault.service';
import { detectSafetyConcern } from './relationships.rules';
import type { SafetySupportNotice } from './relationships.types';
import {
  RelationshipDateIdea,
  type DateCostLevel,
  type DateEnergyRequired,
  type DateWeatherFit,
} from './schemas/relationship-date-idea.schema';
import { RelationshipPerson } from './schemas/relationship-person.schema';
import {
  RelationshipProtectedBlock,
  type ProtectedBlockStatus,
} from './schemas/relationship-protected-block.schema';
import { decryptPayload, encryptPayload } from './vault-crypto.util';

interface DateIdeaPayload {
  title: string;
  estimatedCostBrl: number | null;
  travelMinutes: number;
  needsReservation: boolean;
  reservationLeadDays: number;
  reservationInfo: string;
  notes: string;
}

interface ProtectedBlockPayload {
  title: string;
  dateIdeaId: string | null;
  travelMinutes: number;
  needsReservation: boolean;
  reservationDone: boolean;
  reservationLeadDays?: number;
  notes: string;
}

/** Sem antecedência escolhida, o lembrete de reservar sai dois dias antes. */
const DEFAULT_RESERVATION_LEAD_DAYS = 2;
const MAX_RITUAL_WEEKS = 26;

export interface ProtectedBlockView {
  id: string;
  personId: string;
  title: string;
  date: string;
  startMinute: number;
  durationMinutes: number;
  travelMinutes: number;
  isRitual: boolean;
  recurrenceWeeklyDay: number | null;
  silenceGuardian: boolean;
  muteWorkNotices: boolean;
  status: ProtectedBlockStatus;
  routineCommitmentId: string | null;
  dateIdeaId: string | null;
  needsReservation: boolean;
  reservationDone: boolean;
  reservationLeadDays: number;
  notes: string;
  createdAt: string;
}

export interface DateSuggestionsResponse {
  context: DateSuggestionContext;
  suggestions: DateSuggestionItem[];
}

function assertObjectId(id: string, label: string): void {
  if (!isValidObjectId(id)) throw new BadRequestException(`${label} inválido.`);
}

function asId(raw: unknown): string {
  return String(raw);
}

/**
 * Fase 20 — Fatia 3: Banco de encontros, "Algo novo juntos", sugestão por Energia/agenda/orçamento
 * e Tempo Protegido ("Reservado" na rotina + silêncio no Guardião e nos avisos de trabalho).
 */
@Injectable()
export class RelationshipDatesTimeService {
  constructor(
    @InjectModel(RelationshipPerson.name)
    private readonly personModel: Model<RelationshipPerson>,
    @InjectModel(RelationshipDateIdea.name)
    private readonly ideaModel: Model<RelationshipDateIdea>,
    @InjectModel(RelationshipProtectedBlock.name)
    private readonly blockModel: Model<RelationshipProtectedBlock>,
    private readonly vault: RelationshipVaultService,
    @Optional() private readonly commitments?: CommitmentsService,
    @Optional() private readonly routine?: RoutineService,
    @Optional() private readonly energyReader?: EnergyReaderService,
    @Optional() private readonly protectedWindows?: ProtectedWindowService,
  ) {}

  private async ensurePersonOwned(uid: string, personId: string): Promise<void> {
    assertObjectId(personId, 'ID da pessoa');
    const exists = await this.personModel
      .exists({ _id: { $eq: String(personId) }, userId: { $eq: uid } })
      .exec();
    if (!exists) throw new NotFoundException('Pessoa não encontrada no Diário.');
  }

  private decryptIdea(dek: Buffer, doc: Record<string, unknown>): DateIdeaView {
    const payload = decryptPayload<DateIdeaPayload>(
      dek,
      doc.encryptedPayload as Parameters<typeof decryptPayload>[1],
    );
    return {
      id: asId(doc._id),
      personId: String(doc.personId),
      title: payload.title,
      costLevel: (doc.costLevel as DateCostLevel) ?? 'low',
      estimatedCostBrl: payload.estimatedCostBrl ?? null,
      durationMinutes: Number(doc.durationMinutes ?? 120),
      travelMinutes: payload.travelMinutes ?? 0,
      weather: (doc.weather as DateWeatherFit) ?? 'any',
      energyRequired: (doc.energyRequired as DateEnergyRequired) ?? 'medium',
      needsReservation: Boolean(payload.needsReservation),
      reservationLeadDays: payload.reservationLeadDays ?? 0,
      reservationInfo: payload.reservationInfo ?? '',
      tried: Boolean(doc.tried),
      wantToRepeat: Boolean(doc.wantToRepeat),
      notes: payload.notes ?? '',
      createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : new Date().toISOString(),
    };
  }

  private decryptBlock(dek: Buffer, doc: Record<string, unknown>): ProtectedBlockView {
    const payload = decryptPayload<ProtectedBlockPayload>(
      dek,
      doc.encryptedPayload as Parameters<typeof decryptPayload>[1],
    );
    return {
      id: asId(doc._id),
      personId: String(doc.personId),
      title: payload.title,
      date: String(doc.date),
      startMinute: Number(doc.startMinute),
      durationMinutes: Number(doc.durationMinutes),
      travelMinutes: payload.travelMinutes ?? 0,
      isRitual: Boolean(doc.isRitual),
      recurrenceWeeklyDay: typeof doc.recurrenceWeeklyDay === 'number' ? doc.recurrenceWeeklyDay : null,
      silenceGuardian: doc.silenceGuardian !== false,
      muteWorkNotices: doc.muteWorkNotices !== false,
      status: (doc.status as ProtectedBlockStatus) ?? 'scheduled',
      routineCommitmentId: (doc.routineCommitmentId as string | null) ?? null,
      dateIdeaId: payload.dateIdeaId ?? null,
      needsReservation: Boolean(payload.needsReservation),
      reservationDone: Boolean(payload.reservationDone),
      reservationLeadDays: payload.reservationLeadDays ?? DEFAULT_RESERVATION_LEAD_DAYS,
      notes: payload.notes ?? '',
      createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : new Date().toISOString(),
    };
  }

  // --------------------------------------------------------------------------- Banco de Encontros (Itens 22–24)

  async listDateIdeas(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
    onlyNewTogether = false,
  ): Promise<DateIdeaView[]> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');
    const filter: Record<string, unknown> = {
      userId: { $eq: uid },
      personId: { $eq: String(personId) },
    };
    if (onlyNewTogether) filter.tried = false;
    const docs = await this.ideaModel.find(filter).sort({ createdAt: -1 }).lean().exec();
    return docs.map((d) => this.decryptIdea(dek, d as unknown as Record<string, unknown>));
  }

  async createDateIdea(
    userId: string | undefined,
    vaultToken: string | undefined,
    dto: CreateDateIdeaDto,
  ): Promise<{ idea: DateIdeaView; safetyNotice: SafetySupportNotice }> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    await this.ensurePersonOwned(uid, dto.personId);

    const payload: DateIdeaPayload = {
      title: dto.title.trim(),
      estimatedCostBrl: dto.estimatedCostBrl ?? null,
      travelMinutes: dto.travelMinutes ?? 0,
      needsReservation: dto.needsReservation === true,
      reservationLeadDays: dto.reservationLeadDays ?? 0,
      reservationInfo: dto.reservationInfo?.trim() ?? '',
      notes: dto.notes?.trim() ?? '',
    };

    const created = await this.ideaModel.create({
      userId: uid,
      personId: String(dto.personId),
      tried: dto.tried === true,
      wantToRepeat: dto.wantToRepeat === true,
      costLevel: dto.costLevel ?? 'low',
      weather: dto.weather ?? 'any',
      energyRequired: dto.energyRequired ?? 'medium',
      durationMinutes: dto.durationMinutes ?? 120,
      encryptedPayload: encryptPayload(dek, payload),
    });

    return {
      idea: this.decryptIdea(dek, created.toObject() as unknown as Record<string, unknown>),
      safetyNotice: detectSafetyConcern(`${payload.title} ${payload.notes}`),
    };
  }

  async updateDateIdea(
    userId: string | undefined,
    vaultToken: string | undefined,
    id: string,
    dto: UpdateDateIdeaDto,
  ): Promise<DateIdeaView> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(id, 'ID do encontro');

    const doc = await this.ideaModel.findOne({ _id: { $eq: String(id) }, userId: { $eq: uid } }).exec();
    if (!doc) throw new NotFoundException('Ideia de encontro não encontrada.');

    const current = decryptPayload<DateIdeaPayload>(dek, doc.encryptedPayload);
    const nextPayload: DateIdeaPayload = {
      title: dto.title !== undefined ? dto.title.trim() : current.title,
      estimatedCostBrl:
        dto.estimatedCostBrl !== undefined ? dto.estimatedCostBrl : current.estimatedCostBrl,
      travelMinutes: dto.travelMinutes !== undefined ? dto.travelMinutes : current.travelMinutes,
      needsReservation:
        dto.needsReservation !== undefined ? dto.needsReservation : current.needsReservation,
      reservationLeadDays:
        dto.reservationLeadDays !== undefined ? dto.reservationLeadDays : current.reservationLeadDays,
      reservationInfo:
        dto.reservationInfo !== undefined ? dto.reservationInfo.trim() : current.reservationInfo,
      notes: dto.notes !== undefined ? dto.notes.trim() : current.notes,
    };

    if (dto.tried !== undefined) doc.tried = dto.tried;
    if (dto.wantToRepeat !== undefined) doc.wantToRepeat = dto.wantToRepeat;
    if (dto.costLevel !== undefined) doc.costLevel = dto.costLevel;
    if (dto.weather !== undefined) doc.weather = dto.weather;
    if (dto.energyRequired !== undefined) doc.energyRequired = dto.energyRequired;
    if (dto.durationMinutes !== undefined) doc.durationMinutes = dto.durationMinutes;
    doc.encryptedPayload = encryptPayload(dek, nextPayload);
    await doc.save();

    return this.decryptIdea(dek, doc.toObject() as unknown as Record<string, unknown>);
  }

  async deleteDateIdea(
    userId: string | undefined,
    vaultToken: string | undefined,
    id: string,
  ): Promise<{ deleted: true; id: string }> {
    const uid = userIdOr(userId);
    this.vault.requireDek(uid, vaultToken);
    assertObjectId(id, 'ID do encontro');
    const res = await this.ideaModel
      .deleteOne({ _id: { $eq: String(id) }, userId: { $eq: uid } })
      .exec();
    if (!res.deletedCount) throw new NotFoundException('Ideia de encontro não encontrada.');
    return { deleted: true, id };
  }

  async suggestDates(
    userId: string | undefined,
    vaultToken: string | undefined,
    params: {
      personId: string;
      date?: string;
      maxBudgetBrl?: number | null;
      weather?: DateWeatherFit;
      onlyNewTogether?: boolean;
      availableMinutesOverride?: number | null;
    },
  ): Promise<DateSuggestionsResponse> {
    const uid = userIdOr(userId);
    const ideas = await this.listDateIdeas(uid, vaultToken, params.personId, false);
    const targetDate =
      params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : await this.vault.today(uid);

    const [energyReading, budget] = await Promise.all([
      this.energyReader
        ? this.energyReader.read(uid).catch(() => ({ level: NEUTRAL_ENERGY_FALLBACK }))
        : Promise.resolve({ level: NEUTRAL_ENERGY_FALLBACK }),
      this.routine ? this.routine.budget(uid, targetDate).catch(() => null) : Promise.resolve(null),
    ]);

    const bestWindowMinutes = budget?.windows?.length
      ? Math.max(...budget.windows.map((w) => w.end - w.start))
      : null;

    const availableMinutes =
      typeof params.availableMinutesOverride === 'number'
        ? params.availableMinutesOverride
        : bestWindowMinutes;

    const context: DateSuggestionContext = {
      date: targetDate,
      energyScore: energyReading.level,
      energyLevel: mapHeroEnergyToLevel(energyReading.level),
      availableMinutes,
      maxBudgetBrl: typeof params.maxBudgetBrl === 'number' ? params.maxBudgetBrl : null,
      weather: params.weather ?? 'any',
      onlyNewTogether: params.onlyNewTogether === true,
    };

    return {
      context,
      suggestions: suggestDateIdeas(ideas, context),
    };
  }

  // --------------------------------------------------------------------------- Tempo Protegido & Aviso Semanal (Itens 25–27)

  async listProtectedBlocks(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
  ): Promise<ProtectedBlockView[]> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');
    const docs = await this.blockModel
      .find({ userId: { $eq: uid }, personId: { $eq: String(personId) } })
      .sort({ date: 1, startMinute: 1 })
      .lean()
      .exec();
    return docs.map((d) => this.decryptBlock(dek, d as unknown as Record<string, unknown>));
  }

  private async createSingleProtectedBlock(
    uid: string,
    dek: Buffer,
    dto: CreateProtectedBlockDto,
    date: string,
    payload: ProtectedBlockPayload,
    today: string,
  ): Promise<ProtectedBlockView> {
    const span = spanWithTravel(dto.startMinute, dto.durationMinutes, payload.travelMinutes);
    // Item 25 + 46: na Rotina Invisível aparece SOMENTE "Reservado", nunca o nome nem motivo.
    let routineCommitmentId: string | null = null;
    if (this.commitments) {
      const createdCommitment = await this.commitments.create(uid, {
        name: 'Reservado',
        date,
        ...span,
      });
      routineCommitmentId = createdCommitment.id;
    }

    const silenceGuardian = dto.silenceGuardian !== false;
    const muteWorkNotices = dto.muteWorkNotices !== false;
    const tzOffsetMinutes = dto.tzOffsetMinutes ?? 0;

    const created = await this.blockModel.create({
      userId: uid,
      personId: String(dto.personId),
      date,
      startMinute: dto.startMinute,
      durationMinutes: dto.durationMinutes,
      isRitual: dto.isRitual === true,
      recurrenceWeeklyDay: dto.recurrenceWeeklyDay ?? null,
      silenceGuardian,
      muteWorkNotices,
      status: 'scheduled',
      routineCommitmentId,
      tzOffsetMinutes,
      reservedStartMinute: span.startMinute,
      reservedDurationMinutes: span.durationMinutes,
      remindDays: this.reservationDays(date, payload, today),
      encryptedPayload: encryptPayload(dek, payload),
    });

    // Item 26: registra janela opaca para o Guardião e avisos de trabalho sem expor motivo.
    await this.protectWindow(uid, asId(created._id), {
      date,
      startMinute: span.startMinute,
      durationMinutes: span.durationMinutes,
      tzOffsetMinutes,
      silenceGuardian,
      muteWorkNotices,
    });

    return this.decryptBlock(dek, created.toObject() as unknown as Record<string, unknown>);
  }

  private reservationDays(date: string, payload: ProtectedBlockPayload, today: string): string[] {
    const leadDays = payload.reservationLeadDays ?? DEFAULT_RESERVATION_LEAD_DAYS;
    const { needsReservation, reservationDone } = payload;
    return reservationRemindDays({ date, needsReservation, reservationDone, leadDays }, today);
  }

  private async protectWindow(
    uid: string,
    sourceRefId: string,
    block: {
      date: string;
      startMinute: number;
      durationMinutes: number;
      tzOffsetMinutes: number;
      silenceGuardian: boolean;
      muteWorkNotices: boolean;
    },
  ): Promise<void> {
    const { date, startMinute, durationMinutes, tzOffsetMinutes, ...flags } = block;
    await this.protectedWindows?.upsertWindow(uid, {
      sourceRefId,
      ...computeProtectedWindowBounds(date, startMinute, durationMinutes, tzOffsetMinutes),
      ...flags,
    });
  }

  async createProtectedBlock(
    userId: string | undefined,
    vaultToken: string | undefined,
    dto: CreateProtectedBlockDto,
  ): Promise<{ block: ProtectedBlockView; createdCount: number; safetyNotice: SafetySupportNotice }> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    await this.ensurePersonOwned(uid, dto.personId);

    const payload: ProtectedBlockPayload = {
      title: dto.title.trim(),
      dateIdeaId: dto.dateIdeaId ?? null,
      travelMinutes: dto.travelMinutes ?? 0,
      needsReservation: dto.needsReservation === true,
      reservationDone: false,
      reservationLeadDays: dto.reservationLeadDays || DEFAULT_RESERVATION_LEAD_DAYS,
      notes: dto.notes?.trim() ?? '',
    };

    const weeks =
      dto.isRitual === true && typeof dto.repeatWeeks === 'number'
        ? Math.max(1, Math.min(MAX_RITUAL_WEEKS, Math.trunc(dto.repeatWeeks)))
        : 1;

    const today = await this.vault.today(uid);
    const start = dto.isRitual === true ? firstOnWeekday(dto.date, dto.recurrenceWeeklyDay) : dto.date;
    const first = await this.createSingleProtectedBlock(uid, dek, dto, start, payload, today);
    for (let week = 1; week < weeks; week += 1) {
      const date = addDays(start, week * 7);
      await this.createSingleProtectedBlock(uid, dek, dto, date, payload, today);
    }

    return {
      block: first,
      createdCount: weeks,
      safetyNotice: detectSafetyConcern(`${payload.title} ${payload.notes}`),
    };
  }

  async updateProtectedBlock(
    userId: string | undefined,
    vaultToken: string | undefined,
    id: string,
    dto: UpdateProtectedBlockDto,
  ): Promise<ProtectedBlockView> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(id, 'ID do bloco protegido');

    const doc = await this.blockModel.findOne({ _id: { $eq: String(id) }, userId: { $eq: uid } }).exec();
    if (!doc) throw new NotFoundException('Bloco de tempo protegido não encontrado.');

    const current = decryptPayload<ProtectedBlockPayload>(dek, doc.encryptedPayload);
    const nextPayload: ProtectedBlockPayload = {
      ...current,
      reservationDone: dto.reservationDone !== undefined ? dto.reservationDone : current.reservationDone,
      notes: dto.notes !== undefined ? dto.notes.trim() : current.notes,
    };

    if (dto.status !== undefined) doc.status = dto.status;
    if (dto.silenceGuardian !== undefined) doc.silenceGuardian = dto.silenceGuardian;
    if (dto.muteWorkNotices !== undefined) doc.muteWorkNotices = dto.muteWorkNotices;
    doc.remindDays =
      doc.status === 'scheduled'
        ? this.reservationDays(doc.date, nextPayload, await this.vault.today(uid))
        : [];
    doc.encryptedPayload = encryptPayload(dek, nextPayload);
    await doc.save();

    if (doc.status === 'scheduled') {
      // o Guardião e os avisos leem a janela, e não o bloco: a escolha nova precisa chegar lá
      await this.protectWindow(uid, asId(doc._id), {
        date: doc.date,
        startMinute: doc.reservedStartMinute ?? doc.startMinute,
        durationMinutes: doc.reservedDurationMinutes ?? doc.durationMinutes,
        tzOffsetMinutes: doc.tzOffsetMinutes ?? 0,
        silenceGuardian: doc.silenceGuardian !== false,
        muteWorkNotices: doc.muteWorkNotices !== false,
      });
    }
    if (doc.status === 'cancelled' || doc.status === 'completed') {
      await this.protectedWindows?.removeBySource(uid, asId(doc._id)).catch(() => undefined);
      if (doc.status === 'cancelled' && doc.routineCommitmentId && this.commitments) {
        await this.commitments.remove(uid, doc.routineCommitmentId).catch(() => undefined);
      }
    }

    return this.decryptBlock(dek, doc.toObject() as unknown as Record<string, unknown>);
  }

  async deleteProtectedBlock(
    userId: string | undefined,
    vaultToken: string | undefined,
    id: string,
  ): Promise<{ deleted: true; id: string }> {
    const uid = userIdOr(userId);
    this.vault.requireDek(uid, vaultToken);
    assertObjectId(id, 'ID do bloco protegido');

    const doc = await this.blockModel
      .findOneAndDelete({ _id: { $eq: String(id) }, userId: { $eq: uid } })
      .lean()
      .exec();
    if (!doc) throw new NotFoundException('Bloco de tempo protegido não encontrado.');

    await this.protectedWindows?.removeBySource(uid, asId(doc._id)).catch(() => undefined);
    if (doc.routineCommitmentId && this.commitments) {
      await this.commitments.remove(uid, doc.routineCommitmentId).catch(() => undefined);
    }
    return { deleted: true, id };
  }

  async getNextWeekSpaceWarning(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
    referenceDate?: string,
  ): Promise<NextWeekSpaceWarning> {
    const uid = userIdOr(userId);
    this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');

    const base =
      referenceDate && /^\d{4}-\d{2}-\d{2}$/.test(referenceDate)
        ? referenceDate
        : await this.vault.today(uid);
    const nextDays = Array.from({ length: 7 }, (_, i) => addDays(base, i + 1));

    const scheduledProtectedCount = await this.blockModel
      .countDocuments({
        userId: { $eq: uid },
        personId: { $eq: String(personId) },
        status: 'scheduled',
        date: { $gte: nextDays[0], $lte: nextDays[6] },
      })
      .exec();

    const daySummaries: NextWeekDaySummary[] = await Promise.all(
      nextDays.map(async (date) => {
        if (!this.routine) {
          return {
            date,
            freeMinutes: 240,
            bestSlotStartMinute: 1140,
            bestSlotDurationMinutes: 180,
          };
        }
        const budget = await this.routine.budget(uid, date).catch(() => null);
        const windows = budget?.windows ?? [];
        const best = windows.reduce<{ start: number; dur: number } | null>((acc, w) => {
          const dur = w.end - w.start;
          if (!acc || dur > acc.dur) return { start: w.start, dur };
          return acc;
        }, null);
        return {
          date,
          freeMinutes: budget?.freeMinutes ?? 0,
          bestSlotStartMinute: best?.start ?? null,
          bestSlotDurationMinutes: best?.dur ?? 0,
        };
      }),
    );

    return evaluateNextWeekSpace(daySummaries, scheduledProtectedCount);
  }
}
