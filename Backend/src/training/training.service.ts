import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { CommitmentsService } from '../routine/commitments/commitments.service';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { normalizeTzOffset } from '../gamification/rules/game-days.util';
import { localToday } from '../gamification/services/local-today';
import { RoutineService } from '../routine/routine.service';
import { addDays, isDayKey } from '../routine/routine.util';
import { DomainEventBus, DomainEvents, HealthPlanActionEvent } from '../shared/events';
import { userIdOr } from '../shared/user/default-user';
import { TrainingExercise } from './schemas/training-exercise.schema';
import { TrainingMacrocycle } from './schemas/training-macrocycle.schema';
import { TrainingMicrocycle } from './schemas/training-microcycle.schema';
import { TrainingWorkoutLog } from './schemas/training-workout-log.schema';
import { computeTrainingDayImpact, type TrainingDayImpact } from './training-integration.rules';
import { TrainingWorkoutService } from './training-workout.service';
import type {
  AddMesocycleDto,
  CreateExerciseDto,
  CreateMacrocycleDto,
  CreateMicrocycleSessionDto,
  PlannedExerciseDto,
  RescheduleSessionDto,
  UpdateExerciseDto,
  UpdateMacrocycleDto,
  UpdateMesocycleWeekDto,
  UpdateMicrocycleSessionDto,
} from './training.dto';
import {
  buildMesocycleWeeks,
  evaluateRescheduleRecovery,
  findBestTrainingSlotInRoutine,
  findMesocycleWeekForDate,
  normalizeStringList,
  trainingDayOfWeek,
  trainingMondayOf,
  type ActiveCycleContext,
} from './training.rules';
import { trainingWeekFor } from './training-today';
import {
  DEFAULT_EXERCISE_SEEDS,
  type MesocycleData,
  type MicrocycleSessionData,
  type MuscleGroup,
  type PlannedExerciseItem,
  type TrainingWeekIntensity,
} from './training.types';

export interface ExerciseView {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  equipment: string[];
  notes: string;
  substitutes: string[];
  isCardio: boolean;
  archived: boolean;
}

export interface MacrocycleView {
  id: string;
  title: string;
  goal: string;
  startDate: string;
  targetDate: string;
  active: boolean;
  notes: string;
  mesocycles: MesocycleData[];
}

export interface MicrocycleView {
  id: string | null;
  weekStart: string;
  weekEnd: string;
  macrocycleId: string | null;
  mesocycleId: string | null;
  mesocycleTitle: string | null;
  weekIntensity: TrainingWeekIntensity;
  isDeload: boolean;
  notes: string;
  cycleContext: ActiveCycleContext | null;
  sessions: MicrocycleSessionData[];
}

export interface RescheduleResult {
  microcycle: MicrocycleView;
  recoveryCheck: {
    ok: boolean;
    warning: string | null;
    suggestedAlternativeDate: string | null;
  };
}

function asRec(val: unknown): Record<string, unknown> {
  return (val ?? {}) as Record<string, unknown>;
}

function asStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function asId(val: unknown): string | null {
  if (typeof val === 'string' && val.length > 0) return val;
  if (val && typeof (val as { toString?: () => string }).toString === 'function') {
    const s = (val as { toString: () => string }).toString();
    return s && s !== '[object Object]' ? s : null;
  }
  return null;
}

function assertObjectId(id: string, label: string): void {
  if (!isValidObjectId(id)) {
    throw new BadRequestException(`${label} inválido.`);
  }
}

function toExerciseView(raw: unknown): ExerciseView {
  const doc = asRec(raw);
  return {
    id: asId(doc._id) ?? '',
    name: asStr(doc.name),
    muscleGroup: (doc.muscleGroup as MuscleGroup) ?? 'full_body',
    secondaryMuscles: ((doc.secondaryMuscles as MuscleGroup[]) ?? []).slice(),
    equipment: ((doc.equipment as string[]) ?? []).slice(),
    notes: asStr(doc.notes),
    substitutes: ((doc.substitutes as string[]) ?? []).slice(),
    isCardio: doc.isCardio === true,
    archived: doc.archived === true,
  };
}

function toMacrocycleView(raw: unknown): MacrocycleView {
  const doc = asRec(raw);
  return {
    id: asId(doc._id) ?? '',
    title: asStr(doc.title),
    goal: asStr(doc.goal),
    startDate: asStr(doc.startDate),
    targetDate: asStr(doc.targetDate),
    active: doc.active === true,
    notes: asStr(doc.notes),
    mesocycles: ((doc.mesocycles as MesocycleData[]) ?? []).map((m) => ({
      ...m,
      weeks: (m.weeks ?? []).map((w) => ({ ...w })),
    })),
  };
}

function sanitizePlannedExercises(
  items: readonly PlannedExerciseDto[] | undefined,
): PlannedExerciseItem[] {
  return (items ?? []).map((item) => ({
    exerciseId: item.exerciseId ?? null,
    name: item.name.trim(),
    muscleGroup: item.muscleGroup,
    targetSets: item.targetSets ?? 3,
    targetReps: (item.targetReps ?? '8-12').trim(),
    targetRpe: item.targetRpe ?? null,
    restSeconds: item.restSeconds ?? 90,
    notes: (item.notes ?? '').trim(),
  }));
}

function collectMuscles(
  explicit: readonly MuscleGroup[] | undefined,
  exercises: readonly PlannedExerciseItem[],
): MuscleGroup[] {
  const set = new Set<MuscleGroup>(explicit ?? []);
  for (const ex of exercises) set.add(ex.muscleGroup);
  return [...set];
}

function sortSessions(sessions: readonly MicrocycleSessionData[]): MicrocycleSessionData[] {
  return [...sessions].sort((a, b) => a.date.localeCompare(b.date) || a.plannedMinute - b.plannedMinute);
}

/**
 * Serviço do Campo de Treino (Fase 19 — Fatia 3, itens 20 a 23):
 * macrociclos, mesociclos com semana leve, microciclos encaixados na rotina e catálogo de exercícios.
 */
@Injectable()
export class TrainingService {
  constructor(
    @InjectModel(TrainingExercise.name) private readonly exerciseModel: Model<TrainingExercise>,
    @InjectModel(TrainingMacrocycle.name) private readonly macroModel: Model<TrainingMacrocycle>,
    @InjectModel(TrainingMicrocycle.name) private readonly microModel: Model<TrainingMicrocycle>,
    private readonly routine: RoutineService,
    private readonly ledger: GameLedgerService,
    @Optional() private readonly commitments?: CommitmentsService,
    @Optional() private readonly workouts?: TrainingWorkoutService,
    @Optional()
    @InjectModel(TrainingWorkoutLog.name)
    private readonly workoutModel?: Model<TrainingWorkoutLog>,
    @Optional() private readonly events?: DomainEventBus,
  ) {}

  // ------------------------------------------------------------------------------- catálogo de exercícios

  async listExercises(
    userId: string | undefined,
    filters: { muscleGroup?: string; equipment?: string; q?: string } = {},
  ): Promise<ExerciseView[]> {
    const uid = userIdOr(userId);
    const query: Record<string, unknown> = { userId: { $eq: uid }, archived: { $ne: true } };
    if (filters.muscleGroup && filters.muscleGroup !== 'all') {
      query.muscleGroup = { $eq: filters.muscleGroup };
    }
    const rows = await this.exerciseModel.find(query).sort({ muscleGroup: 1, name: 1 }).lean().exec();
    let list = rows.map(toExerciseView);

    if (filters.equipment?.trim()) {
      const eq = filters.equipment.trim().toLowerCase();
      list = list.filter((e) => e.equipment.some((item) => item.toLowerCase().includes(eq)));
    }
    if (filters.q?.trim()) {
      const q = filters.q.trim().toLowerCase();
      list = list.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          e.notes.toLowerCase().includes(q) ||
          e.substitutes.some((s) => s.toLowerCase().includes(q)),
      );
    }
    return list;
  }

  async seedExercises(
    userId: string | undefined,
  ): Promise<{ added: number; exercises: ExerciseView[] }> {
    const uid = userIdOr(userId);
    const existing = await this.listExercises(uid);
    const names = new Set(existing.map((e) => e.name.toLowerCase()));
    let added = 0;

    for (const seed of DEFAULT_EXERCISE_SEEDS) {
      if (names.has(seed.name.toLowerCase())) continue;
      await this.exerciseModel.create({
        userId: uid,
        ...seed,
        archived: false,
      });
      added += 1;
    }
    return { added, exercises: await this.listExercises(uid) };
  }

  async createExercise(userId: string | undefined, dto: CreateExerciseDto): Promise<ExerciseView> {
    const uid = userIdOr(userId);
    const name = dto.name?.trim();
    if (!name) throw new BadRequestException('Informe o nome do exercício.');
    const created = await this.exerciseModel.create({
      userId: uid,
      name,
      muscleGroup: dto.muscleGroup,
      secondaryMuscles: dto.secondaryMuscles ?? [],
      equipment: normalizeStringList(dto.equipment, 12),
      notes: (dto.notes ?? '').trim(),
      substitutes: normalizeStringList(dto.substitutes, 10),
      isCardio: dto.isCardio === true || dto.muscleGroup === 'cardio',
      archived: false,
    });
    return toExerciseView(created.toObject());
  }

  async updateExercise(
    userId: string | undefined,
    id: string,
    dto: UpdateExerciseDto,
  ): Promise<ExerciseView> {
    const uid = userIdOr(userId);
    assertObjectId(id, 'ID do exercício');
    const prev = await this.exerciseModel
      .findOne({ _id: { $eq: id }, userId: { $eq: uid } })
      .lean()
      .exec();
    if (!prev) throw new NotFoundException('Exercício não encontrado.');
    const prevRec = asRec(prev);

    const updated = await this.exerciseModel
      .findOneAndUpdate(
        { _id: { $eq: id }, userId: { $eq: uid } },
        {
          $set: {
            name: dto.name !== undefined ? dto.name.trim() : asStr(prevRec.name),
            muscleGroup: dto.muscleGroup ?? (prevRec.muscleGroup as MuscleGroup),
            secondaryMuscles: dto.secondaryMuscles ?? (prevRec.secondaryMuscles as MuscleGroup[]),
            equipment:
              dto.equipment !== undefined
                ? normalizeStringList(dto.equipment, 12)
                : (prevRec.equipment as string[]),
            notes: dto.notes !== undefined ? dto.notes.trim() : asStr(prevRec.notes),
            substitutes:
              dto.substitutes !== undefined
                ? normalizeStringList(dto.substitutes, 10)
                : (prevRec.substitutes as string[]),
            isCardio: dto.isCardio ?? prevRec.isCardio === true,
            archived: dto.archived ?? prevRec.archived === true,
          },
        },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
    if (!updated) throw new NotFoundException('Exercício não encontrado.');
    return toExerciseView(updated);
  }

  async removeExercise(userId: string | undefined, id: string): Promise<{ deleted: true; id: string }> {
    const uid = userIdOr(userId);
    assertObjectId(id, 'ID do exercício');
    const res = await this.exerciseModel.deleteOne({ _id: { $eq: id }, userId: { $eq: uid } }).exec();
    if (!res.deletedCount) throw new NotFoundException('Exercício não encontrado.');
    return { deleted: true, id };
  }

  // ------------------------------------------------------------------------------- macrociclo & mesociclos

  async listMacrocycles(userId: string | undefined): Promise<MacrocycleView[]> {
    const uid = userIdOr(userId);
    const docs = await this.macroModel
      .find({ userId: { $eq: uid } })
      .sort({ active: -1, updatedAt: -1 })
      .lean()
      .exec();
    return docs.map(toMacrocycleView);
  }

  async createMacrocycle(userId: string | undefined, dto: CreateMacrocycleDto): Promise<MacrocycleView> {
    const uid = userIdOr(userId);
    const title = dto.title?.trim();
    if (!title) throw new BadRequestException('Informe o nome do macrociclo.');
    if (!isDayKey(dto.targetDate)) throw new BadRequestException('Data-alvo inválida.');
    const startDate = await trainingWeekFor(this.ledger, uid, dto.startDate);
    const isActive = dto.active !== false;

    if (isActive) {
      await this.macroModel
        .updateMany({ userId: { $eq: uid }, active: { $eq: true } }, { $set: { active: false } })
        .exec();
    }

    const created = await this.macroModel.create({
      userId: uid,
      title,
      goal: (dto.goal ?? '').trim(),
      startDate,
      targetDate: dto.targetDate,
      active: isActive,
      notes: (dto.notes ?? '').trim(),
      mesocycles: [],
    });
    return toMacrocycleView(created.toObject());
  }

  async updateMacrocycle(
    userId: string | undefined,
    id: string,
    dto: UpdateMacrocycleDto,
  ): Promise<MacrocycleView> {
    const uid = userIdOr(userId);
    assertObjectId(id, 'ID do macrociclo');
    const existing = await this.macroModel.findOne({ _id: { $eq: id }, userId: { $eq: uid } }).exec();
    if (!existing) throw new NotFoundException('Macrociclo não encontrado.');

    if (dto.active === true) {
      await this.macroModel
        .updateMany({ userId: { $eq: uid }, _id: { $ne: existing._id } }, { $set: { active: false } })
        .exec();
    }

    if (dto.title !== undefined) existing.title = dto.title.trim();
    if (dto.goal !== undefined) existing.goal = dto.goal.trim();
    if (dto.startDate && isDayKey(dto.startDate)) existing.startDate = trainingMondayOf(dto.startDate);
    if (dto.targetDate && isDayKey(dto.targetDate)) existing.targetDate = dto.targetDate;
    if (dto.active !== undefined) existing.active = dto.active;
    if (dto.notes !== undefined) existing.notes = dto.notes.trim();

    await existing.save();
    return toMacrocycleView(existing.toObject());
  }

  async removeMacrocycle(
    userId: string | undefined,
    id: string,
  ): Promise<{ deleted: true; id: string }> {
    const uid = userIdOr(userId);
    assertObjectId(id, 'ID do macrociclo');
    const res = await this.macroModel.deleteOne({ _id: { $eq: id }, userId: { $eq: uid } }).exec();
    if (!res.deletedCount) throw new NotFoundException('Macrociclo não encontrado.');
    return { deleted: true, id };
  }

  async addMesocycle(
    userId: string | undefined,
    macrocycleId: string,
    dto: AddMesocycleDto,
  ): Promise<MacrocycleView> {
    const uid = userIdOr(userId);
    assertObjectId(macrocycleId, 'ID do macrociclo');
    const macro = await this.macroModel
      .findOne({ _id: { $eq: macrocycleId }, userId: { $eq: uid } })
      .exec();
    if (!macro) throw new NotFoundException('Macrociclo não encontrado.');

    const lastMeso = macro.mesocycles[macro.mesocycles.length - 1];
    const defaultStart = lastMeso
      ? addDays(lastMeso.startDate, lastMeso.weeksCount * 7)
      : macro.startDate;
    const startDate = await trainingWeekFor(this.ledger, uid, dto.startDate ?? defaultStart);
    const weeksCount = dto.weeksCount ?? 4;
    const weeks = buildMesocycleWeeks(
      startDate,
      weeksCount,
      dto.focus,
      dto.targetSessions ?? 3,
      dto.includeDeload !== false,
    );

    const newMeso: MesocycleData = {
      id: `meso_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      order: macro.mesocycles.length + 1,
      title: dto.title.trim(),
      focus: dto.focus,
      startDate,
      weeksCount,
      notes: (dto.notes ?? '').trim(),
      weeks,
    };

    macro.mesocycles = [...macro.mesocycles, newMeso];
    await macro.save();
    return toMacrocycleView(macro.toObject());
  }

  async updateMesocycleWeek(
    userId: string | undefined,
    macrocycleId: string,
    mesoId: string,
    weekNumber: number,
    dto: UpdateMesocycleWeekDto,
  ): Promise<MacrocycleView> {
    const uid = userIdOr(userId);
    assertObjectId(macrocycleId, 'ID do macrociclo');
    const macro = await this.macroModel
      .findOne({ _id: { $eq: macrocycleId }, userId: { $eq: uid } })
      .exec();
    if (!macro) throw new NotFoundException('Macrociclo não encontrado.');

    const mesoIdx = macro.mesocycles.findIndex((m) => m.id === mesoId);
    if (mesoIdx < 0) throw new NotFoundException('Mesociclo não encontrado.');

    const targetMeso = macro.mesocycles[mesoIdx];
    const weekIdx = targetMeso.weeks.findIndex((w) => w.weekNumber === weekNumber);
    if (weekIdx < 0) throw new NotFoundException('Semana do mesociclo não encontrada.');

    const cur = targetMeso.weeks[weekIdx];
    const nextDeload = dto.isDeload ?? (dto.intensity === 'light' ? true : cur.isDeload);
    const updatedWeek = {
      ...cur,
      intensity: dto.intensity ?? (nextDeload ? 'light' : cur.intensity),
      volumePercent: dto.volumePercent ?? cur.volumePercent,
      targetSessions: dto.targetSessions ?? cur.targetSessions,
      targetRpe: dto.targetRpe ?? cur.targetRpe,
      isDeload: nextDeload,
      notes: dto.notes !== undefined ? dto.notes.trim() : cur.notes,
    };

    macro.mesocycles = macro.mesocycles.map((m, i) =>
      i === mesoIdx ? { ...m, weeks: m.weeks.map((w, wi) => (wi === weekIdx ? updatedWeek : w)) } : m,
    );
    await macro.save();
    return toMacrocycleView(macro.toObject());
  }

  async removeMesocycle(
    userId: string | undefined,
    macrocycleId: string,
    mesoId: string,
  ): Promise<MacrocycleView> {
    const uid = userIdOr(userId);
    assertObjectId(macrocycleId, 'ID do macrociclo');
    const macro = await this.macroModel
      .findOne({ _id: { $eq: macrocycleId }, userId: { $eq: uid } })
      .exec();
    if (!macro) throw new NotFoundException('Macrociclo não encontrado.');

    macro.mesocycles = macro.mesocycles
      .filter((m) => m.id !== mesoId)
      .map((m, idx) => ({ ...m, order: idx + 1 }));
    await macro.save();
    return toMacrocycleView(macro.toObject());
  }

  // ------------------------------------------------------------------------------- microciclo semanal

  private async activeMacroContext(uid: string, weekStart: string): Promise<ActiveCycleContext | null> {
    const active = await this.macroModel
      .findOne({ userId: { $eq: uid }, active: { $eq: true } })
      .lean()
      .exec();
    if (!active) return null;
    return findMesocycleWeekForDate(toMacrocycleView(active), weekStart);
  }

  private async routineSlotHint(uid: string, date: string, durationMinutes: number) {
    const [blocks, commitments] = await Promise.all([
      this.routine.inForce(uid, date, 1),
      this.routine.commitmentsBetween(uid, date, date),
    ]);
    return findBestTrainingSlotInRoutine(date, durationMinutes, blocks, commitments);
  }

  private toMicrocycleView(
    raw: unknown,
    weekStart: string,
    cycleContext: ActiveCycleContext | null,
  ): MicrocycleView {
    const doc = raw ? asRec(raw) : null;
    return {
      id: doc ? asId(doc._id) : null,
      weekStart,
      weekEnd: addDays(weekStart, 6),
      macrocycleId: cycleContext?.macrocycleId ?? (doc ? asId(doc.macrocycleId) : null),
      mesocycleId: cycleContext?.mesocycleId ?? (doc ? asId(doc.mesocycleId) : null),
      mesocycleTitle:
        cycleContext?.mesocycleTitle ??
        (doc && typeof doc.mesocycleTitle === 'string' ? doc.mesocycleTitle : null),
      weekIntensity:
        cycleContext?.week.intensity ??
        (doc?.weekIntensity as TrainingWeekIntensity | undefined) ??
        'medium',
      isDeload: cycleContext?.week.isDeload ?? doc?.isDeload === true,
      notes: doc ? asStr(doc.notes) : '',
      cycleContext,
      sessions: doc ? sortSessions((doc.sessions as MicrocycleSessionData[]) ?? []) : [],
    };
  }

  async getMicrocycleWeek(userId: string | undefined, weekStartRaw?: string): Promise<MicrocycleView> {
    const uid = userIdOr(userId);
    const weekStart = await trainingWeekFor(this.ledger, uid, weekStartRaw);
    const [doc, ctx] = await Promise.all([
      this.microModel
        .findOne({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
        .lean()
        .exec(),
      this.activeMacroContext(uid, weekStart),
    ]);
    return this.toMicrocycleView(doc, weekStart, ctx);
  }

  private async ensureMicrocycle(uid: string, weekStart: string, ctx: ActiveCycleContext | null) {
    const existing = await this.microModel
      .findOne({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
      .exec();
    if (existing) return existing;
    return this.microModel.create({
      userId: uid,
      weekStart,
      macrocycleId: ctx?.macrocycleId ?? null,
      mesocycleId: ctx?.mesocycleId ?? null,
      mesocycleTitle: ctx?.mesocycleTitle ?? null,
      weekIntensity: ctx?.week.intensity ?? 'medium',
      isDeload: ctx?.week.isDeload ?? false,
      notes: '',
      sessions: [],
    });
  }

  async addMicrocycleSession(
    userId: string | undefined,
    dto: CreateMicrocycleSessionDto,
  ): Promise<MicrocycleView> {
    const uid = userIdOr(userId);
    if (!isDayKey(dto.date)) throw new BadRequestException('Data da sessão inválida.');
    const weekStart = await trainingWeekFor(this.ledger, uid, dto.weekStart ?? dto.date);
    const ctx = await this.activeMacroContext(uid, weekStart);
    const micro = await this.ensureMicrocycle(uid, weekStart, ctx);

    const duration = dto.durationMinutes ?? 60;
    const hint = await this.routineSlotHint(uid, dto.date, duration);
    const plannedExercises = sanitizePlannedExercises(dto.plannedExercises);
    const muscleGroups = collectMuscles(dto.muscleGroups, plannedExercises);
    const intensity = dto.intensity ?? ctx?.week.intensity ?? 'medium';

    const newSession: MicrocycleSessionData = {
      id: `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      date: dto.date,
      dayOfWeek: trainingDayOfWeek(dto.date),
      title: dto.title.trim(),
      kind: dto.kind ?? 'hypertrophy',
      plannedMinute: dto.plannedMinute ?? hint.plannedMinute,
      durationMinutes: duration,
      intensity,
      muscleGroups,
      plannedExercises,
      status: 'planned',
      routineHint: hint.routineHint,
      routineCommitmentId: null,
      recoveryWarning: null,
      notes: (dto.notes ?? '').trim(),
    };

    const recovery = evaluateRescheduleRecovery(newSession, dto.date, weekStart, micro.sessions);
    newSession.recoveryWarning = recovery.warning;

    micro.sessions = sortSessions([...micro.sessions, newSession]);
    await micro.save();
    return this.toMicrocycleView(micro.toObject(), weekStart, ctx);
  }

  async updateMicrocycleSession(
    userId: string | undefined,
    sessionId: string,
    dto: UpdateMicrocycleSessionDto,
  ): Promise<MicrocycleView> {
    const uid = userIdOr(userId);
    const weekStart = await trainingWeekFor(this.ledger, uid, dto.weekStart);
    const ctx = await this.activeMacroContext(uid, weekStart);
    const micro = await this.microModel
      .findOne({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
      .exec();
    if (!micro) throw new NotFoundException('Microciclo semanal não encontrado.');

    const idx = micro.sessions.findIndex((s) => s.id === sessionId);
    if (idx < 0) throw new NotFoundException('Sessão de treino não encontrada.');

    const cur = micro.sessions[idx];
    const nextExercises =
      dto.plannedExercises !== undefined
        ? sanitizePlannedExercises(dto.plannedExercises)
        : cur.plannedExercises;
    const nextMuscles =
      dto.muscleGroups !== undefined
        ? collectMuscles(dto.muscleGroups, nextExercises)
        : cur.muscleGroups;
    const nextKind = dto.kind ?? cur.kind;
    const nextStatus = dto.status ?? cur.status;
    const nextTitle = dto.title !== undefined ? dto.title.trim() : cur.title;

    // cópia simples: o `...s` de um subdocumento do Mongoose perde a data, e a ordenação quebrava
    const { sessions } = micro.toObject<{ sessions: MicrocycleSessionData[] }>();
    micro.sessions = sortSessions(
      sessions.map((s, i) =>
        i === idx
          ? {
              ...s,
              title: nextTitle,
              kind: nextKind,
              plannedMinute: dto.plannedMinute ?? s.plannedMinute,
              durationMinutes: dto.durationMinutes ?? s.durationMinutes,
              intensity: dto.intensity ?? s.intensity,
              muscleGroups: nextMuscles,
              plannedExercises: nextExercises,
              status: nextStatus,
              notes: dto.notes !== undefined ? dto.notes.trim() : s.notes,
            }
          : s,
      ),
    );
    await micro.save();

    if (
      cur.status !== 'done' &&
      nextStatus === 'done' &&
      (nextKind === 'recovery' || nextKind === 'mobility')
    ) {
      this.events?.publish(
        DomainEvents.HealthPlanAction,
        new HealthPlanActionEvent(uid, {
          action: 'planned_rest_day',
          refId: cur.id,
          date: cur.date,
          label: `Descanso/recuperação cumprido conforme o plano: ${nextTitle}`,
        }),
      );
    }

    return this.toMicrocycleView(micro.toObject(), weekStart, ctx);
  }

  /** Remarca sessão avaliando descanso muscular (48h) e atualizando encaixe na Rotina Invisível (Item 22). */
  async rescheduleSession(
    userId: string | undefined,
    sessionId: string,
    dto: RescheduleSessionDto,
  ): Promise<RescheduleResult> {
    const uid = userIdOr(userId);
    if (!isDayKey(dto.targetDate)) throw new BadRequestException('Nova data inválida.');
    const weekStart = await trainingWeekFor(this.ledger, uid, dto.weekStart ?? dto.targetDate);
    const ctx = await this.activeMacroContext(uid, weekStart);
    const micro = await this.microModel
      .findOne({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
      .exec();
    if (!micro) throw new NotFoundException('Microciclo semanal não encontrado.');

    const idx = micro.sessions.findIndex((s) => s.id === sessionId);
    if (idx < 0) throw new NotFoundException('Sessão de treino não encontrada.');

    const cur = micro.sessions[idx];
    const recoveryCheck = evaluateRescheduleRecovery(cur, dto.targetDate, weekStart, micro.sessions);
    const hint = await this.routineSlotHint(uid, dto.targetDate, cur.durationMinutes);
    const nextMinute = dto.plannedMinute ?? hint.plannedMinute;

    if (cur.routineCommitmentId && this.commitments) {
      try {
        await this.commitments.update(uid, cur.routineCommitmentId, {
          name: `Treino: ${cur.title}`,
          date: dto.targetDate,
          startMinute: nextMinute,
          durationMinutes: cur.durationMinutes,
        });
      } catch {
        // Compromisso pode ter sido removido manualmente na agenda
      }
    }

    micro.sessions = sortSessions(
      micro.sessions.map((s, i) =>
        i === idx
          ? {
              ...s,
              date: dto.targetDate,
              dayOfWeek: trainingDayOfWeek(dto.targetDate),
              plannedMinute: nextMinute,
              routineHint: hint.routineHint,
              recoveryWarning: recoveryCheck.warning,
              status: 'rescheduled',
            }
          : s,
      ),
    );
    await micro.save();
    return {
      microcycle: this.toMicrocycleView(micro.toObject(), weekStart, ctx),
      recoveryCheck,
    };
  }

  async reserveSessionInRoutine(
    userId: string | undefined,
    sessionId: string,
    weekStartRaw?: string,
  ): Promise<MicrocycleView> {
    const uid = userIdOr(userId);
    const weekStart = await trainingWeekFor(this.ledger, uid, weekStartRaw);
    const ctx = await this.activeMacroContext(uid, weekStart);
    const micro = await this.microModel
      .findOne({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
      .exec();
    if (!micro) throw new NotFoundException('Microciclo semanal não encontrado.');

    const idx = micro.sessions.findIndex((s) => s.id === sessionId);
    if (idx < 0) throw new NotFoundException('Sessão de treino não encontrada.');
    const cur = micro.sessions[idx];

    let commitmentId = cur.routineCommitmentId;
    if (this.commitments) {
      const payload = {
        name: `Treino: ${cur.title}`,
        date: cur.date,
        startMinute: cur.plannedMinute,
        durationMinutes: cur.durationMinutes,
      };
      if (commitmentId) {
        try {
          commitmentId = (await this.commitments.update(uid, commitmentId, payload)).id;
        } catch {
          commitmentId = (await this.commitments.create(uid, payload)).id;
        }
      } else {
        commitmentId = (await this.commitments.create(uid, payload)).id;
      }
    }

    micro.sessions = micro.sessions.map((s, i) =>
      i === idx ? { ...s, routineCommitmentId: commitmentId } : s,
    );
    await micro.save();
    return this.toMicrocycleView(micro.toObject(), weekStart, ctx);
  }

  async removeMicrocycleSession(
    userId: string | undefined,
    sessionId: string,
    weekStartRaw?: string,
  ): Promise<MicrocycleView> {
    const uid = userIdOr(userId);
    const weekStart = await trainingWeekFor(this.ledger, uid, weekStartRaw);
    const ctx = await this.activeMacroContext(uid, weekStart);
    const micro = await this.microModel
      .findOne({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
      .exec();
    if (!micro) throw new NotFoundException('Microciclo semanal não encontrado.');

    micro.sessions = micro.sessions.filter((s) => s.id !== sessionId);
    await micro.save();
    return this.toMicrocycleView(micro.toObject(), weekStart, ctx);
  }

  // ------------------------------------------------------------------------------- integração com o dia (Itens 29 e 32)

  /** Impacto do treino na capacidade e na Energia do dia (Fase 19, item 29). */
  async getDayImpact(userId: string | undefined, dateRaw?: string): Promise<TrainingDayImpact> {
    const uid = userIdOr(userId);
    const date = dateRaw && isDayKey(dateRaw) ? dateRaw : await localToday(this.ledger, uid);
    const weekStart = trainingMondayOf(date);
    const [micro, workoutRows] = await Promise.all([
      this.getMicrocycleWeek(uid, weekStart),
      this.workoutModel
        ? this.workoutModel
            .find({ userId: { $eq: uid }, date: { $eq: date } })
            .lean()
            .exec()
        : Promise.resolve([]),
    ]);

    const plannedSessions = micro.sessions.filter((s) => s.date === date);
    const loggedWorkouts = workoutRows.map((raw) => {
      const doc = asRec(raw);
      return {
        id: asId(doc._id) ?? '',
        title: asStr(doc.title, 'Treino'),
        kind: (doc.kind as MicrocycleSessionData['kind']) ?? 'hypertrophy',
        durationMinutes: typeof doc.durationMinutes === 'number' ? doc.durationMinutes : 45,
        sessionRpe: typeof doc.sessionRpe === 'number' ? doc.sessionRpe : null,
        finishedAt: typeof doc.finishedAt === 'string' ? doc.finishedAt : null,
        microcycleSessionId:
          typeof doc.microcycleSessionId === 'string' ? doc.microcycleSessionId : null,
      };
    });

    return computeTrainingDayImpact({
      date,
      plannedSessions,
      loggedWorkouts,
      isDeloadWeek: micro.isDeload,
      tzOffsetMinutes: normalizeTzOffset((await this.ledger?.getState(uid))?.tzOffsetMinutes),
    });
  }

  /**
   * Registra um dia de descanso/recuperação planejado como cumprido (Fase 19, item 32).
   * Descanso vale como parte do plano (XP ético idempotente por data).
   */
  async markRestDayDone(
    userId: string | undefined,
    dateRaw?: string,
    note?: string,
  ): Promise<{ date: string; recorded: true; message: string }> {
    const uid = userIdOr(userId);
    const date = dateRaw && isDayKey(dateRaw) ? dateRaw : await localToday(this.ledger, uid);
    const label = note?.trim()
      ? `Descanso planejado cumprido: ${note.trim().slice(0, 80)}`
      : 'Descanso planejado cumprido como parte do ciclo';
    this.events?.publish(
      DomainEvents.HealthPlanAction,
      new HealthPlanActionEvent(uid, {
        action: 'planned_rest_day',
        refId: `rest:${date}`,
        date,
        label,
      }),
    );
    return {
      date,
      recorded: true,
      message: 'Descanso registrado como parte do plano — recuperar também faz evoluir.',
    };
  }

  // ------------------------------------------------------------------------------- exportação / exclusão

  async exportAllData(userId: string | undefined) {
    const uid = userIdOr(userId);
    const [exercises, macrocycles, microcycles, extra] = await Promise.all([
      this.listExercises(uid),
      this.listMacrocycles(uid),
      this.microModel
        .find({ userId: { $eq: uid } })
        .sort({ weekStart: -1 })
        .lean()
        .exec(),
      this.workouts ? this.workouts.exportAll(uid) : Promise.resolve({ workoutLogs: [], painLogs: [] }),
    ]);
    return {
      exportedAt: new Date().toISOString(),
      domain: 'training',
      exercises,
      macrocycles,
      microcycles,
      workoutLogs: extra.workoutLogs,
      painLogs: extra.painLogs,
    };
  }

  async deleteAllData(userId: string | undefined) {
    const uid = userIdOr(userId);
    const [exercises, macrocycles, microcycles, extra] = await Promise.all([
      this.exerciseModel.deleteMany({ userId: { $eq: uid } }).exec(),
      this.macroModel.deleteMany({ userId: { $eq: uid } }).exec(),
      this.microModel.deleteMany({ userId: { $eq: uid } }).exec(),
      this.workouts ? this.workouts.deleteAll(uid) : Promise.resolve({ workoutLogs: 0, painLogs: 0 }),
    ]);
    return {
      deleted: true,
      counts: {
        exercises: exercises.deletedCount ?? 0,
        macrocycles: macrocycles.deletedCount ?? 0,
        microcycles: microcycles.deletedCount ?? 0,
        workoutLogs: extra.workoutLogs,
        painLogs: extra.painLogs,
      },
    };
  }
}
