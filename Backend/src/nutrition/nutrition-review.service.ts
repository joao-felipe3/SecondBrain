import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { addDays, isDayKey } from '../routine/routine.util';
import { DomainEventBus, DomainEvents, HealthPlanActionEvent } from '../shared/events';
import { userIdOr } from '../shared/user/default-user';
import { TrainingService } from '../training/training.service';
import type { CreateBodyMeasurementDto, UpsertWeeklyHealthReviewDto } from './nutrition-review.dto';
import {
  buildCycleMealSync,
  computeBodyMeasurementTrends,
  type BodyMeasurementTrend,
  type CycleMealSyncResult,
} from './nutrition-review.rules';
import { localToday, weekStartFor } from './nutrition-today';
import { NutritionService } from './nutrition.service';
import { BodyMeasurement } from './schemas/body-measurement.schema';
import {
  NutritionWeeklyReview,
  type WeeklyHealthBlocker,
} from './schemas/nutrition-weekly-review.schema';

export interface WeeklyHealthReviewView {
  id: string;
  weekStart: string;
  blockers: WeeklyHealthBlocker[];
  whatWorked: string;
  oneAdjustment: string;
  completedAt: string;
}

export interface BodyMeasurementView {
  id: string;
  date: string;
  weightKg: number | null;
  waistCm: number | null;
  chestCm: number | null;
  hipCm: number | null;
  armCm: number | null;
  thighCm: number | null;
  notes: string;
}

export interface BodyMeasurementsOverview {
  numberlessMode: boolean;
  remindersEnabled: boolean;
  entries: BodyMeasurementView[];
  trends: BodyMeasurementTrend[];
}

function asRec(val: unknown): Record<string, unknown> {
  return (val ?? {}) as Record<string, unknown>;
}

function asStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function asNumOrNull(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function asId(val: unknown): string {
  if (typeof val === 'string') return val;
  if (val && typeof (val as { toString?: () => string }).toString === 'function') {
    const s = (val as { toString: () => string }).toString();
    return s === '[object Object]' ? '' : s;
  }
  return '';
}

function toReviewView(raw: unknown): WeeklyHealthReviewView {
  const doc = asRec(raw);
  const completedAt =
    doc.completedAt instanceof Date
      ? doc.completedAt.toISOString()
      : typeof doc.completedAt === 'string'
        ? doc.completedAt
        : new Date().toISOString();
  return {
    id: asId(doc._id),
    weekStart: asStr(doc.weekStart),
    blockers: ((doc.blockers as WeeklyHealthBlocker[]) ?? []).slice(),
    whatWorked: asStr(doc.whatWorked),
    oneAdjustment: asStr(doc.oneAdjustment),
    completedAt,
  };
}

function toMeasurementView(raw: unknown): BodyMeasurementView {
  const doc = asRec(raw);
  return {
    id: asId(doc._id),
    date: asStr(doc.date),
    weightKg: asNumOrNull(doc.weightKg),
    waistCm: asNumOrNull(doc.waistCm),
    chestCm: asNumOrNull(doc.chestCm),
    hipCm: asNumOrNull(doc.hipCm),
    armCm: asNumOrNull(doc.armCm),
    thighCm: asNumOrNull(doc.thighCm),
    notes: asStr(doc.notes),
  };
}

/**
 * Integração cardápio × ciclo de treino, revisão semanal em 5 minutos e medidas opcionais em tendência
 * (Fase 19 — Fatia 6, itens 30, 34, 35 e 36).
 */
@Injectable()
export class NutritionReviewService {
  constructor(
    @InjectModel(NutritionWeeklyReview.name)
    private readonly reviewModel: Model<NutritionWeeklyReview>,
    @InjectModel(BodyMeasurement.name)
    private readonly measurementModel: Model<BodyMeasurement>,
    private readonly nutrition: NutritionService,
    private readonly ledger: GameLedgerService,
    @Optional() private readonly training?: TrainingService,
    @Optional() private readonly events?: DomainEventBus,
  ) {}

  // --------------------------------------------------------------------------- Item 30: cardápio × ciclo

  async getCycleSync(userId: string | undefined, weekStartRaw?: string): Promise<CycleMealSyncResult> {
    const uid = userIdOr(userId);
    const weekStart = await weekStartFor(this.ledger, uid, weekStartRaw);
    const nextWeekStart = addDays(weekStart, 7);

    const [mealPlan, currentMicro, nextMicro] = await Promise.all([
      this.nutrition.getWeekPlan(uid, weekStart),
      this.training ? this.training.getMicrocycleWeek(uid, weekStart) : Promise.resolve(null),
      this.training ? this.training.getMicrocycleWeek(uid, nextWeekStart) : Promise.resolve(null),
    ]);

    return buildCycleMealSync({
      weekStart,
      nextWeekStart,
      currentWeekIntensity: currentMicro?.weekIntensity ?? 'medium',
      currentWeekIsDeload: currentMicro?.isDeload ?? false,
      nextWeekIntensity: nextMicro?.weekIntensity ?? 'medium',
      nextWeekIsDeload: nextMicro?.isDeload ?? false,
      trainingSessions: currentMicro?.sessions ?? [],
      mealSlots: mealPlan.slots,
    });
  }

  // --------------------------------------------------------------------------- Item 34: revisão 5 min

  async listWeeklyReviews(userId: string | undefined, limit = 12): Promise<WeeklyHealthReviewView[]> {
    const uid = userIdOr(userId);
    const safeLimit = Math.max(1, Math.min(52, Math.round(limit)));
    const docs = await this.reviewModel
      .find({ userId: { $eq: uid } })
      .sort({ weekStart: -1 })
      .limit(safeLimit)
      .lean()
      .exec();
    return docs.map(toReviewView);
  }

  async saveWeeklyReview(
    userId: string | undefined,
    weekStartRaw: string,
    dto: UpsertWeeklyHealthReviewDto,
  ): Promise<WeeklyHealthReviewView> {
    const uid = userIdOr(userId);
    const weekStart = await weekStartFor(this.ledger, uid, weekStartRaw);
    const oneAdjustment = dto.oneAdjustment?.trim();
    if (!oneAdjustment) {
      throw new BadRequestException('Escolha 1 ajuste concreto para a próxima semana.');
    }

    const blockers = [...new Set(dto.blockers ?? [])];
    const now = new Date();
    const saved = await this.reviewModel
      .findOneAndUpdate(
        { userId: { $eq: uid }, weekStart: { $eq: weekStart } },
        {
          $set: {
            blockers,
            whatWorked: (dto.whatWorked ?? '').trim(),
            oneAdjustment,
            completedAt: now,
          },
          $setOnInsert: { userId: uid, weekStart },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .lean()
      .exec();

    const view = toReviewView(saved);
    this.events?.publish(
      DomainEvents.HealthPlanAction,
      new HealthPlanActionEvent(uid, {
        action: 'weekly_review',
        refId: `review:${weekStart}`,
        date: await localToday(this.ledger, uid),
        label: `Revisão semanal de 5 min concluída (${weekStart})`,
      }),
    );
    return view;
  }

  // --------------------------------------------------------------------------- Item 35: medidas opcionais

  async listMeasurements(userId: string | undefined, limit = 40): Promise<BodyMeasurementsOverview> {
    const uid = userIdOr(userId);
    const safeLimit = Math.max(1, Math.min(120, Math.round(limit)));
    const [profile, docs] = await Promise.all([
      this.nutrition.getProfile(uid),
      this.measurementModel
        .find({ userId: { $eq: uid } })
        .sort({ date: -1, createdAt: -1 })
        .limit(safeLimit)
        .lean()
        .exec(),
    ]);

    const entries = docs.map(toMeasurementView);
    const trends = computeBodyMeasurementTrends(entries);

    return {
      numberlessMode: profile.numberlessMode === true,
      remindersEnabled: profile.measurementRemindersEnabled === true,
      entries,
      trends,
    };
  }

  async addMeasurement(
    userId: string | undefined,
    dto: CreateBodyMeasurementDto,
  ): Promise<BodyMeasurementView> {
    const uid = userIdOr(userId);
    const hasAnyMetric = [
      dto.weightKg,
      dto.waistCm,
      dto.chestCm,
      dto.hipCm,
      dto.armCm,
      dto.thighCm,
    ].some((v) => typeof v === 'number' && Number.isFinite(v));

    if (!hasAnyMetric) {
      throw new BadRequestException('Informe ao menos uma medida para registrar.');
    }

    const date = dto.date && isDayKey(dto.date) ? dto.date : await localToday(this.ledger, uid);
    const created = await this.measurementModel.create({
      userId: uid,
      date,
      weightKg: dto.weightKg ?? null,
      waistCm: dto.waistCm ?? null,
      chestCm: dto.chestCm ?? null,
      hipCm: dto.hipCm ?? null,
      armCm: dto.armCm ?? null,
      thighCm: dto.thighCm ?? null,
      notes: (dto.notes ?? '').trim(),
    });
    return toMeasurementView(created.toObject());
  }

  async removeMeasurement(
    userId: string | undefined,
    id: string,
  ): Promise<{ deleted: true; id: string }> {
    const uid = userIdOr(userId);
    if (!isValidObjectId(id)) {
      throw new BadRequestException('ID da medida inválido.');
    }
    const res = await this.measurementModel
      .deleteOne({ _id: { $eq: String(id) }, userId: { $eq: uid } })
      .exec();
    if (!res.deletedCount) throw new NotFoundException('Registro de medida não encontrado.');
    return { deleted: true, id };
  }
}
