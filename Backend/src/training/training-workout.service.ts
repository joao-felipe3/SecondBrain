import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { localToday } from '../gamification/services/local-today';
import { addDays, isDayKey } from '../routine/routine.util';
import { DomainEventBus, DomainEvents, HealthPlanActionEvent } from '../shared/events';
import { userIdOr } from '../shared/user/default-user';
import { TrainingExercise } from './schemas/training-exercise.schema';
import { TrainingMacrocycle } from './schemas/training-macrocycle.schema';
import { TrainingMicrocycle } from './schemas/training-microcycle.schema';
import { TrainingPainLog } from './schemas/training-pain-log.schema';
import { TrainingWorkoutLog } from './schemas/training-workout-log.schema';
import type {
  CardioEntryDto,
  CreatePainLogDto,
  CreateWorkoutLogDto,
  ProgressionPreviewDto,
  WorkoutExerciseLogDto,
} from './training-workout.dto';
import {
  buildProgressionSuggestion,
  computeExerciseRecordsAndEvolution,
  computeWeeklyMuscleVolume,
  evaluatePainSafety,
  extractExerciseLastMark,
  type PainLogInput,
  type WorkoutRecordInput,
} from './training-workout.rules';
import { estimateWorkoutEnergyCost } from './training-integration.rules';
import { trainingWeekFor } from './training-today';
import { diffDaysKeys, findMesocycleWeekForDate, trainingMondayOf } from './training.rules';
import type {
  CardioEntryData,
  CardioZone,
  ExerciseRecordStat,
  MesocycleData,
  MuscleVolumeStat,
  PainActionTaken,
  PainBodyArea,
  PainSafetyGuidance,
  PainSensation,
  PainSeverity,
  ProgressionSuggestion,
  TrainingSessionKind,
  WorkoutExerciseLogData,
} from './training.types';

export interface WorkoutLogView {
  id: string;
  clientId: string | null;
  date: string;
  weekStart: string;
  title: string;
  kind: TrainingSessionKind;
  microcycleWeekStart: string | null;
  microcycleSessionId: string | null;
  durationMinutes: number;
  startedAt: string | null;
  finishedAt: string | null;
  sessionRpe: number | null;
  exercises: WorkoutExerciseLogData[];
  cardio: CardioEntryData | null;
  notes: string;
}

export interface PainLogView {
  id: string;
  date: string;
  bodyArea: PainBodyArea;
  exerciseId: string | null;
  exerciseName: string | null;
  workoutLogId: string | null;
  severity: PainSeverity;
  sensation: PainSensation;
  actionTaken: PainActionTaken;
  notes: string;
}

export interface CardioAnalyticsSummary {
  weekSessions: number;
  weekMinutes: number;
  weekDistanceKm: number;
  fit3SyncedCount: number;
  zones: Partial<Record<CardioZone, number>>;
  recent: Array<{
    workoutId: string;
    date: string;
    title: string;
    cardio: CardioEntryData;
  }>;
}

export interface TrainingAnalyticsView {
  weekStart: string;
  weekEnd: string;
  sessionsThisWeek: number;
  totalWorkingSetsThisWeek: number;
  totalVolumeKgThisWeek: number;
  weeklyMuscleVolume: MuscleVolumeStat[];
  exerciseRecords: ExerciseRecordStat[];
  cardioSummary: CardioAnalyticsSummary;
}

function asRec(val: unknown): Record<string, unknown> {
  return (val ?? {}) as Record<string, unknown>;
}

function asStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function asNum(val: unknown, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

function asNumOrNull(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function asId(val: unknown): string | null {
  if (typeof val === 'string' && val.length > 0) return val;
  if (val && typeof (val as { toString?: () => string }).toString === 'function') {
    const s = (val as { toString: () => string }).toString();
    return s && s !== '[object Object]' ? s : null;
  }
  return null;
}

function normalizeExercises(
  items: readonly WorkoutExerciseLogDto[] | undefined,
): WorkoutExerciseLogData[] {
  if (!items?.length) return [];
  return items.map((ex) => ({
    exerciseId: ex.exerciseId ?? null,
    name: ex.name.trim(),
    muscleGroup: ex.muscleGroup,
    targetSets: ex.targetSets ?? Math.max(1, ex.sets.length),
    targetReps: (ex.targetReps ?? '8-12').trim() || '8-12',
    restSeconds: ex.restSeconds ?? 90,
    substitutedFrom: ex.substitutedFrom?.trim() || null,
    progressionDecision: ex.progressionDecision ?? 'pending',
    sets: ex.sets.map((s, idx) => ({
      setNumber: s.setNumber ?? idx + 1,
      reps: Math.max(0, Math.round(s.reps)),
      weightKg: Math.max(0, Number(s.weightKg) || 0),
      rpe: typeof s.rpe === 'number' ? s.rpe : null,
      rir: typeof s.rir === 'number' ? s.rir : null,
      restSeconds: s.restSeconds ?? ex.restSeconds ?? 90,
      completed: s.completed !== false,
      isWarmup: Boolean(s.isWarmup),
      notes: (s.notes ?? '').trim(),
    })),
    notes: (ex.notes ?? '').trim(),
  }));
}

function normalizeCardio(raw: CardioEntryDto | null | undefined): CardioEntryData | null {
  if (!raw) return null;
  return {
    modality: raw.modality.trim(),
    durationMinutes: Math.max(1, Math.round(raw.durationMinutes)),
    distanceKm:
      typeof raw.distanceKm === 'number' ? Math.max(0, Math.round(raw.distanceKm * 100) / 100) : null,
    zone: raw.zone ?? null,
    avgHeartRateBpm: typeof raw.avgHeartRateBpm === 'number' ? Math.round(raw.avgHeartRateBpm) : null,
    maxHeartRateBpm: typeof raw.maxHeartRateBpm === 'number' ? Math.round(raw.maxHeartRateBpm) : null,
    steps: typeof raw.steps === 'number' ? Math.max(0, Math.round(raw.steps)) : null,
    source: raw.source ?? 'manual',
    notes: (raw.notes ?? '').trim(),
  };
}

function toWorkoutView(raw: unknown): WorkoutLogView {
  const doc = asRec(raw);
  return {
    id: asId(doc._id) ?? '',
    clientId: typeof doc.clientId === 'string' ? doc.clientId : null,
    date: asStr(doc.date),
    weekStart: asStr(doc.weekStart),
    title: asStr(doc.title),
    kind: (doc.kind as TrainingSessionKind) ?? 'hypertrophy',
    microcycleWeekStart: typeof doc.microcycleWeekStart === 'string' ? doc.microcycleWeekStart : null,
    microcycleSessionId: typeof doc.microcycleSessionId === 'string' ? doc.microcycleSessionId : null,
    durationMinutes: asNum(doc.durationMinutes, 45),
    startedAt: typeof doc.startedAt === 'string' ? doc.startedAt : null,
    finishedAt: typeof doc.finishedAt === 'string' ? doc.finishedAt : null,
    sessionRpe: asNumOrNull(doc.sessionRpe),
    exercises: ((doc.exercises as WorkoutExerciseLogData[]) ?? []).slice(),
    cardio: (doc.cardio as CardioEntryData | null) ?? null,
    notes: asStr(doc.notes),
  };
}

function toPainView(raw: unknown): PainLogView {
  const doc = asRec(raw);
  return {
    id: asId(doc._id) ?? '',
    date: asStr(doc.date),
    bodyArea: (doc.bodyArea as PainBodyArea) ?? 'other',
    exerciseId: typeof doc.exerciseId === 'string' ? doc.exerciseId : null,
    exerciseName: typeof doc.exerciseName === 'string' ? doc.exerciseName : null,
    workoutLogId: typeof doc.workoutLogId === 'string' ? doc.workoutLogId : null,
    severity: (doc.severity as PainSeverity) ?? 'mild',
    sensation: (doc.sensation as PainSensation) ?? 'tightness',
    actionTaken: (doc.actionTaken as PainActionTaken) ?? 'stopped_exercise',
    notes: asStr(doc.notes),
  };
}

function buildCardioSummary(
  workoutsDesc: readonly WorkoutLogView[],
  weekStart: string,
): CardioAnalyticsSummary {
  let weekSessions = 0;
  let weekMinutes = 0;
  let weekDistanceKm = 0;
  let fit3SyncedCount = 0;
  const zones: Partial<Record<CardioZone, number>> = {};
  const recent: CardioAnalyticsSummary['recent'] = [];

  for (const w of workoutsDesc) {
    if (!w.cardio) continue;
    if (recent.length < 10) {
      recent.push({ workoutId: w.id, date: w.date, title: w.title, cardio: w.cardio });
    }
    if (w.weekStart !== weekStart) continue;
    weekSessions += 1;
    weekMinutes += w.cardio.durationMinutes;
    weekDistanceKm += w.cardio.distanceKm ?? 0;
    if (w.cardio.source === 'fit3_health_connect') fit3SyncedCount += 1;
    if (w.cardio.zone) {
      zones[w.cardio.zone] = (zones[w.cardio.zone] ?? 0) + w.cardio.durationMinutes;
    }
  }

  return {
    weekSessions,
    weekMinutes,
    weekDistanceKm: Math.round(weekDistanceKm * 100) / 100,
    fit3SyncedCount,
    zones,
    recent,
  };
}

@Injectable()
export class TrainingWorkoutService {
  constructor(
    @InjectModel(TrainingWorkoutLog.name)
    private readonly workoutModel: Model<TrainingWorkoutLog>,
    @InjectModel(TrainingPainLog.name)
    private readonly painModel: Model<TrainingPainLog>,
    @InjectModel(TrainingExercise.name)
    private readonly exerciseModel: Model<TrainingExercise>,
    @InjectModel(TrainingMacrocycle.name)
    private readonly macroModel: Model<TrainingMacrocycle>,
    @InjectModel(TrainingMicrocycle.name)
    private readonly microModel: Model<TrainingMicrocycle>,
    private readonly ledger: GameLedgerService,
    @Optional() private readonly events?: DomainEventBus,
  ) {}

  async listWorkouts(userId: string | undefined, limit = 30): Promise<WorkoutLogView[]> {
    const uid = userIdOr(userId);
    const safeLimit = Math.max(1, Math.min(100, Math.round(limit)));
    const docs = await this.workoutModel
      .find({ userId: { $eq: uid } })
      .sort({ date: -1, createdAt: -1 })
      .limit(safeLimit)
      .lean()
      .exec();
    return docs.map(toWorkoutView);
  }

  async createWorkout(userId: string | undefined, dto: CreateWorkoutLogDto): Promise<WorkoutLogView> {
    const uid = userIdOr(userId);
    const title = dto.title?.trim();
    if (!title) throw new BadRequestException('Informe o nome da sessão de treino.');

    const cleanClientId = dto.clientId?.trim() || null;
    if (cleanClientId) {
      const existing = await this.workoutModel
        .findOne({ userId: { $eq: uid }, clientId: { $eq: cleanClientId } })
        .lean()
        .exec();
      if (existing) return toWorkoutView(existing);
    }

    const date = dto.date && isDayKey(dto.date) ? dto.date : await localToday(this.ledger, uid);
    const weekStart = trainingMondayOf(date);
    const exercises = normalizeExercises(dto.exercises);
    const cardio = normalizeCardio(dto.cardio);

    if (exercises.length === 0 && !cardio) {
      throw new BadRequestException('Registre ao menos um exercício ou um bloco de cardio.');
    }

    const created = await this.workoutModel.create({
      userId: uid,
      clientId: cleanClientId,
      date,
      weekStart,
      title,
      kind: dto.kind ?? (cardio && exercises.length === 0 ? 'cardio' : 'hypertrophy'),
      microcycleWeekStart: dto.microcycleWeekStart ?? null,
      microcycleSessionId: dto.microcycleSessionId ?? null,
      durationMinutes: dto.durationMinutes ?? cardio?.durationMinutes ?? 45,
      startedAt: dto.startedAt ?? null,
      finishedAt: dto.finishedAt ?? new Date().toISOString(),
      sessionRpe: typeof dto.sessionRpe === 'number' ? dto.sessionRpe : null,
      exercises,
      cardio,
      notes: (dto.notes ?? '').trim(),
    });

    if (dto.microcycleSessionId) {
      await this.markMicrocycleSessionDone(
        uid,
        dto.microcycleWeekStart ?? weekStart,
        dto.microcycleSessionId,
      );
    }

    const view = toWorkoutView(created.toObject());
    const energyCost = estimateWorkoutEnergyCost(view.kind, view.durationMinutes, view.sessionRpe);
    const isRest = view.kind === 'recovery' || view.kind === 'mobility';
    this.events?.publish(
      DomainEvents.HealthPlanAction,
      new HealthPlanActionEvent(uid, {
        action: isRest ? 'planned_rest_day' : 'planned_workout',
        refId: view.id,
        date: view.date,
        label: isRest
          ? `Recuperação concluída conforme o plano: ${view.title}`
          : `Treino concluído conforme o plano: ${view.title}`,
        energyCost,
      }),
    );

    return view;
  }

  private async markMicrocycleSessionDone(
    uid: string,
    weekStartRaw: string,
    sessionId: string,
  ): Promise<void> {
    const weekStart = await trainingWeekFor(this.ledger, uid, weekStartRaw);
    const micro = await this.microModel
      .findOne({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
      .exec();
    if (!micro) return;
    const idx = micro.sessions.findIndex((s) => s.id === sessionId);
    if (idx < 0) return;
    micro.sessions = micro.sessions.map((s, i) => (i === idx ? { ...s, status: 'done' } : s));
    await micro.save();
  }

  async removeWorkout(userId: string | undefined, id: string): Promise<{ deleted: true }> {
    const uid = userIdOr(userId);
    if (!isValidObjectId(id)) throw new BadRequestException('Sessão de treino inválida.');
    const removed = await this.workoutModel
      .findOneAndDelete({ _id: { $eq: String(id) }, userId: { $eq: uid } })
      .exec();
    if (!removed) throw new NotFoundException('Registro de treino não encontrado.');
    return { deleted: true };
  }

  async previewProgression(
    userId: string | undefined,
    dto: ProgressionPreviewDto,
  ): Promise<{ weekStart: string; isDeloadWeek: boolean; suggestions: ProgressionSuggestion[] }> {
    const uid = userIdOr(userId);
    const weekStart = await trainingWeekFor(this.ledger, uid, dto.weekStart);

    const [workoutsRaw, activeMacro, painLogsRaw] = await Promise.all([
      this.workoutModel
        .find({ userId: { $eq: uid } })
        .sort({ date: -1, createdAt: -1 })
        .limit(60)
        .lean()
        .exec(),
      this.macroModel
        .findOne({ userId: { $eq: uid }, active: true })
        .lean()
        .exec(),
      this.painModel
        .find({ userId: { $eq: uid } })
        .sort({ date: -1 })
        .limit(30)
        .lean()
        .exec(),
    ]);

    const macroDoc = activeMacro ? asRec(activeMacro) : null;
    const ctx = macroDoc
      ? findMesocycleWeekForDate(
          {
            id: asId(macroDoc._id) ?? '',
            title: asStr(macroDoc.title),
            mesocycles: ((macroDoc.mesocycles as MesocycleData[]) ?? []).slice(),
          },
          weekStart,
        )
      : null;
    const isDeloadWeek = Boolean(ctx?.week.isDeload);

    const workouts: WorkoutRecordInput[] = workoutsRaw.map((raw) => {
      const v = toWorkoutView(raw);
      return { id: v.id, date: v.date, weekStart: v.weekStart, exercises: v.exercises };
    });

    const today = await localToday(this.ledger, uid);
    const recentPainExercises = new Set(
      painLogsRaw
        .map(toPainView)
        .filter((p) => p.severity !== 'mild' && Math.abs(diffDaysKeys(today, p.date)) <= 14)
        .map((p) => (p.exerciseName ?? '').trim().toLowerCase())
        .filter(Boolean),
    );

    const suggestions = dto.exercises.map((item) => {
      const lastMark = extractExerciseLastMark(
        { exerciseId: item.exerciseId ?? null, name: item.name },
        workouts,
      );
      const recentPain = recentPainExercises.has(item.name.trim().toLowerCase());
      return buildProgressionSuggestion({
        exerciseId: item.exerciseId ?? null,
        name: item.name.trim(),
        muscleGroup: item.muscleGroup,
        targetSets: item.targetSets ?? 3,
        targetReps: item.targetReps ?? '8-12',
        isDeloadWeek,
        lastMark,
        recentPain,
      });
    });

    return { weekStart, isDeloadWeek, suggestions };
  }

  async getAnalytics(userId: string | undefined, weekStartRaw?: string): Promise<TrainingAnalyticsView> {
    const uid = userIdOr(userId);
    const weekStart = await trainingWeekFor(this.ledger, uid, weekStartRaw);
    const weekEnd = addDays(weekStart, 6);

    const docs = await this.workoutModel
      .find({ userId: { $eq: uid } })
      .sort({ date: 1, createdAt: 1 })
      .limit(200)
      .lean()
      .exec();

    const viewsAsc = docs.map(toWorkoutView);
    const recordsAsc: WorkoutRecordInput[] = viewsAsc.map((v) => ({
      id: v.id,
      date: v.date,
      weekStart: v.weekStart,
      exercises: v.exercises,
    }));

    const weeklyMuscleVolume = computeWeeklyMuscleVolume(recordsAsc, weekStart);
    const exerciseRecords = computeExerciseRecordsAndEvolution(recordsAsc);
    const viewsDesc = [...viewsAsc].reverse();
    const cardioSummary = buildCardioSummary(viewsDesc, weekStart);

    const thisWeek = viewsAsc.filter((v) => v.weekStart === weekStart);
    const totalWorkingSetsThisWeek = weeklyMuscleVolume.reduce((acc, m) => acc + m.sets, 0);
    const totalVolumeKgThisWeek = weeklyMuscleVolume.reduce((acc, m) => acc + m.volumeKg, 0);

    return {
      weekStart,
      weekEnd,
      sessionsThisWeek: thisWeek.length,
      totalWorkingSetsThisWeek,
      totalVolumeKgThisWeek,
      weeklyMuscleVolume,
      exerciseRecords,
      cardioSummary,
    };
  }

  async listPainLogs(userId: string | undefined, limit = 30): Promise<PainLogView[]> {
    const uid = userIdOr(userId);
    const safeLimit = Math.max(1, Math.min(100, Math.round(limit)));
    const docs = await this.painModel
      .find({ userId: { $eq: uid } })
      .sort({ date: -1, createdAt: -1 })
      .limit(safeLimit)
      .lean()
      .exec();
    return docs.map(toPainView);
  }

  async createPainLog(
    userId: string | undefined,
    dto: CreatePainLogDto,
  ): Promise<{ log: PainLogView; guidance: PainSafetyGuidance }> {
    const uid = userIdOr(userId);
    const date = dto.date && isDayKey(dto.date) ? dto.date : await localToday(this.ledger, uid);
    const exerciseName = dto.exerciseName?.trim() || null;

    const created = await this.painModel.create({
      userId: uid,
      date,
      bodyArea: dto.bodyArea,
      exerciseId: dto.exerciseId ?? null,
      exerciseName,
      workoutLogId: dto.workoutLogId ?? null,
      severity: dto.severity,
      sensation: dto.sensation ?? 'tightness',
      actionTaken: dto.actionTaken ?? 'stopped_exercise',
      notes: (dto.notes ?? '').trim(),
    });

    const [areaLogsRaw, substitutes] = await Promise.all([
      this.painModel
        .find({ userId: { $eq: uid }, bodyArea: { $eq: dto.bodyArea } })
        .sort({ date: -1 })
        .limit(30)
        .lean()
        .exec(),
      this.findExerciseSubstitutes(uid, dto.exerciseId ?? null, exerciseName),
    ]);

    const areaLogs: PainLogInput[] = areaLogsRaw.map((r) => {
      const v = toPainView(r);
      return {
        date: v.date,
        bodyArea: v.bodyArea,
        exerciseName: v.exerciseName,
        severity: v.severity,
      };
    });

    const log = toPainView(created.toObject());
    const guidance = evaluatePainSafety(
      { date: log.date, bodyArea: log.bodyArea, severity: log.severity, exerciseName: log.exerciseName },
      areaLogs,
      substitutes,
    );

    return { log, guidance };
  }

  private async findExerciseSubstitutes(
    uid: string,
    exerciseId: string | null,
    exerciseName: string | null,
  ): Promise<string[]> {
    if (exerciseId && isValidObjectId(exerciseId)) {
      const doc = await this.exerciseModel
        .findOne({ _id: { $eq: String(exerciseId) }, userId: { $eq: uid } })
        .lean()
        .exec();
      if (doc) return ((asRec(doc).substitutes as string[]) ?? []).slice();
    }
    if (exerciseName) {
      const all = await this.exerciseModel
        .find({ userId: { $eq: uid } })
        .lean()
        .exec();
      const target = exerciseName.toLowerCase();
      const hit = all.find((d) => asStr(asRec(d).name).toLowerCase() === target);
      if (hit) return ((asRec(hit).substitutes as string[]) ?? []).slice();
    }
    return [];
  }

  async removePainLog(userId: string | undefined, id: string): Promise<{ deleted: true }> {
    const uid = userIdOr(userId);
    if (!isValidObjectId(id)) throw new BadRequestException('Registro de dor inválido.');
    const removed = await this.painModel
      .findOneAndDelete({ _id: { $eq: String(id) }, userId: { $eq: uid } })
      .exec();
    if (!removed) throw new NotFoundException('Registro de dor não encontrado.');
    return { deleted: true };
  }

  async exportAll(uid: string) {
    const [workoutLogs, painLogs] = await Promise.all([
      this.workoutModel
        .find({ userId: { $eq: uid } })
        .sort({ date: -1 })
        .lean()
        .exec(),
      this.painModel
        .find({ userId: { $eq: uid } })
        .sort({ date: -1 })
        .lean()
        .exec(),
    ]);
    return { workoutLogs, painLogs };
  }

  async deleteAll(uid: string) {
    const [workoutLogs, painLogs] = await Promise.all([
      this.workoutModel.deleteMany({ userId: { $eq: uid } }).exec(),
      this.painModel.deleteMany({ userId: { $eq: uid } }).exec(),
    ]);
    return {
      workoutLogs: workoutLogs.deletedCount ?? 0,
      painLogs: painLogs.deletedCount ?? 0,
    };
  }
}
