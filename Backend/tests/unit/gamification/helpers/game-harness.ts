// Banco em memória e serviços reais da gamificação para os testes (sem Nest, sem Gemini). Cada onda acrescenta aqui
// os serviços dela. As configurações são um objeto simples que o teste muda à vontade.
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Model } from 'mongoose';
import { GameLedgerEntry, GameLedgerSchema } from '@src/gamification/schemas/game-ledger.schema';
import { CharacterState, CharacterStateSchema } from '@src/gamification/schemas/character-state.schema';
import { GameLedgerService } from '@src/gamification/services/game-ledger.service';
import { CharacterService } from '@src/gamification/services/character.service';
import { GameEventsListener } from '@src/gamification/listeners/game-events.listener';
import { GameBackfillService } from '@src/gamification/services/backfill.service';
import { HpService } from '@src/gamification/services/hp.service';
import { ConsistencyService } from '@src/gamification/services/consistency.service';
import { DurabilityService } from '@src/gamification/services/durability.service';
import { EnergyReaderService } from '@src/gamification/services/energy-reader.service';
import { DayEnergyService } from '@src/gamification/services/day-energy.service';
import { VitalLogService } from '@src/gamification/services/vital-log.service';
import { VitalsService } from '@src/gamification/services/vitals.service';
import { SanityPressureService } from '@src/gamification/services/sanity-pressure.service';
import { EffortService } from '@src/gamification/services/effort.service';
import { EffortLog, EffortLogSchema } from '@src/gamification/schemas/effort-log.schema';
import { VitalEvent, VitalEventSchema } from '@src/gamification/schemas/vital-event.schema';
import {
  DurabilitySignal,
  DurabilitySignalSchema,
} from '@src/gamification/schemas/durability-signal.schema';
import { CyclesService } from '@src/gamification/services/cycles.service';
import { CycleEventsListener } from '@src/projects/listeners/cycle-events.listener';
import { LootService } from '@src/gamification/services/loot.service';
import { GameCycle, GameCycleSchema } from '@src/gamification/schemas/game-cycle.schema';
import { GameLoot, GameLootSchema } from '@src/gamification/schemas/game-loot.schema';
import { ProjectSchema } from '@src/projects/schemas/project.schema';
import { PomodoroSession, PomodoroSessionSchema } from '@src/pomodoro/pomodoro-session.schema';
import { TaskTemplate, TaskTemplateSchema } from '@src/templates/task-template.schema';
import { TemplatesService } from '@src/templates/templates.service';
import { Checkin, CheckinSchema, XpEntry, XpEntrySchema } from '@src/player/player.schema';
import { PlayerXpImportService } from '@src/gamification/services/player-xp-import.service';
import { RewardsService } from '@src/gamification/services/rewards.service';
import { SourceLockService } from '@src/gamification/services/source-lock.service';
import { RewardPassesService } from '@src/gamification/services/reward-passes.service';
import { SourceLock, SourceLockSchema } from '@src/gamification/schemas/source-lock.schema';
import { RewardPass, RewardPassSchema } from '@src/gamification/schemas/reward-pass.schema';
import type { RoutineBlockData } from '@src/routine/routine.util';
import { GameReward, GameRewardSchema } from '@src/gamification/schemas/game-reward.schema';
import { TaskSchema, type TaskDocument } from '@src/tasks/schemas/task.schema';
import { TaskTrashSchema, type TaskTrashDoc } from '@src/tasks/schemas/task-trash.schema';
import { MongooseTaskRepository } from '@src/tasks/repositories/mongoose-task.repository';
import { MongooseProjectRepository } from '@src/projects/repositories/mongoose-project.repository';
import { AbsenceCalendar } from '@src/shared/absence/absence-calendar.service';
import { Absence, AbsenceSchema } from '@src/shared/absence/absence.schema';
import { SETTINGS_DEFAULTS } from '@src/settings/settings.defaults';
import { busOver } from '../../helpers/event-bus';

/** De fábrica as penalidades vêm desligadas; aqui elas valem, que é o que quase todo teste do jogo confere. */
const WITH_PENALTIES = { ...SETTINGS_DEFAULTS, penaltiesEnabled: true };

export interface GameHarness {
  conn: Connection;
  ledgerModel: Model<GameLedgerEntry>;
  stateModel: Model<CharacterState>;
  taskModel: Model<TaskDocument>;
  rewardModel: Model<GameReward>;
  rewards: RewardsService;
  lock: SourceLockService;
  passes: RewardPassesService;
  lockModel: Model<SourceLock>;
  passModel: Model<RewardPass>;
  /** Rotina e encerramentos vistos pela trava, por teste. */
  routineBlocks: RoutineBlockData[];
  closings: Map<string, Date>;
  projectModel: Model<any>;
  sessionModel: Model<PomodoroSession>;
  templateModel: Model<TaskTemplate>;
  cycleModel: Model<GameCycle>;
  lootModel: Model<GameLoot>;
  cycles: CyclesService;
  loot: LootService;
  oldXpModel: Model<XpEntry>;
  oldCheckinModel: Model<Checkin>;
  playerXpImport: PlayerXpImportService;
  emitter: { emit: jest.Mock; emitAsync: jest.Mock };
  settings: Record<string, any>;
  /** Períodos de ausência, no banco em memória. */
  absences: AbsenceCalendar;
  absenceModel: Model<Absence>;
  ledger: GameLedgerService;
  hp: HpService;
  consistency: ConsistencyService;
  durability: DurabilityService;
  durabilitySignalModel: Model<DurabilitySignal>;
  energy: EnergyReaderService;
  character: CharacterService;
  vitalLog: VitalLogService;
  dayEnergy: DayEnergyService;
  vitalsView: VitalsService;
  pressure: SanityPressureService;
  effort: EffortService;
  effortModel: Model<EffortLog>;
  /** Custo de energia da rotina, por teste (a rotina de verdade tem o teste dela). */
  routineCost: jest.Mock;
  /** Âncoras (a rotina de verdade tem o seu teste): `touch` abre o Combo e `meals` são as refeições respondidas. */
  anchors: {
    touch: (blockId: string, day: string, at: Date) => void;
    comboFrom: (userId: string, blockId: string, day: string) => Promise<Date | null>;
    meals: { ate: number; skipped: number };
    mealsOn: (userId: string, day: string) => Promise<{ ate: number; skipped: number }>;
  };
  listener: GameEventsListener;
  backfill: GameBackfillService;
  reset: () => Promise<void>;
  stop: () => Promise<void>;
}

export async function startGameHarness(): Promise<GameHarness> {
  const server = await MongoMemoryServer.create();
  const conn = await mongoose.createConnection(server.getUri()).asPromise();
  const ledgerModel = conn.model<GameLedgerEntry>(GameLedgerEntry.name, GameLedgerSchema);
  const stateModel = conn.model<CharacterState>(CharacterState.name, CharacterStateSchema);
  const taskModel = conn.model<TaskDocument>('Task', TaskSchema);
  const rewardModel = conn.model<GameReward>(GameReward.name, GameRewardSchema);
  const projectModel = conn.model('Project', ProjectSchema);
  const sessionModel = conn.model<PomodoroSession>(PomodoroSession.name, PomodoroSessionSchema);
  const templateModel = conn.model<TaskTemplate>(TaskTemplate.name, TaskTemplateSchema);
  const cycleModel = conn.model<GameCycle>(GameCycle.name, GameCycleSchema);
  const lootModel = conn.model<GameLoot>(GameLoot.name, GameLootSchema);
  const oldXpModel = conn.model<XpEntry>(XpEntry.name, XpEntrySchema);
  const oldCheckinModel = conn.model<Checkin>(Checkin.name, CheckinSchema);
  const durabilitySignalModel = conn.model<DurabilitySignal>(
    DurabilitySignal.name,
    DurabilitySignalSchema,
  );
  const vitalEventModel = conn.model<VitalEvent>(VitalEvent.name, VitalEventSchema);
  const effortModel = conn.model<EffortLog>(EffortLog.name, EffortLogSchema);
  await vitalEventModel.syncIndexes();
  await effortModel.syncIndexes();
  await ledgerModel.syncIndexes();
  await stateModel.syncIndexes();
  await durabilitySignalModel.syncIndexes();

  // `emitAsync` leva os eventos de ciclo ao ouvinte real do módulo de projetos (arquivar e desarquivar)
  // os serviços leem e gravam pelos repositórios de verdade, sobre o banco em memória
  const taskRepository = new MongooseTaskRepository(
    taskModel,
    conn.model<TaskTrashDoc>('TaskTrash', TaskTrashSchema),
  );
  const projectRepository = new MongooseProjectRepository(projectModel as any);
  const projectCycles = new CycleEventsListener(projectRepository);
  const emitter = {
    emit: jest.fn(),
    emitAsync: jest.fn(async (name: string, event: any) => {
      if (name === 'cycle.closed') return [await projectCycles.onCycleClosed(event)];
      if (name === 'cycle.reopened') return [await projectCycles.onCycleReopened(event)];
      return [];
    }),
  };
  // os serviços publicam pelo barramento de verdade, que chama `emit`/`emitAsync` deste emissor simulado
  const bus = busOver(emitter);
  const touched = new Map<string, Date>();
  const harness = {
    anchors: {
      touch: (blockId: string, day: string, at: Date) => void touched.set(`${blockId}:${day}`, at),
      comboFrom: (_userId: string, blockId: string, day: string) =>
        Promise.resolve(touched.get(`${blockId}:${day}`) ?? null),
      meals: { ate: 0, skipped: 0 },
      mealsOn: () => Promise.resolve(harness.anchors.meals),
    },
    conn,
    ledgerModel,
    stateModel,
    taskModel,
    rewardModel,
    projectModel,
    sessionModel,
    templateModel,
    cycleModel,
    lootModel,
    oldXpModel,
    oldCheckinModel,
    durabilitySignalModel,
    emitter,
    settings: { ...WITH_PENALTIES } as Record<string, any>,
  } as unknown as GameHarness;

  const settingsService = { getSettings: jest.fn(async () => ({ ...harness.settings })) };
  harness.ledger = new GameLedgerService(ledgerModel, stateModel, bus);
  harness.absenceModel = conn.model<Absence>(Absence.name, AbsenceSchema);
  harness.absences = new AbsenceCalendar(harness.absenceModel);
  harness.hp = new HpService(harness.ledger, taskRepository, projectRepository, harness.absences);
  harness.consistency = new ConsistencyService(harness.ledger, harness.absences);
  harness.durability = new DurabilityService(
    durabilitySignalModel,
    harness.ledger,
    taskRepository,
    harness.absences,
  );
  const vitals = new VitalLogService(vitalEventModel, bus);
  harness.energy = new EnergyReaderService(harness.ledger, vitals);
  harness.dayEnergy = new DayEnergyService(harness.ledger, harness.durability, harness.energy);
  harness.character = new CharacterService(
    harness.ledger,
    settingsService as any,
    harness.hp,
    bus,
    taskRepository,
    harness.consistency,
    harness.durability,
    harness.energy,
    vitals,
    harness.dayEnergy,
    harness.absences,
  );
  harness.vitalLog = vitals;
  harness.vitalsView = new VitalsService(harness.character, harness.ledger, harness.durability, vitals);
  harness.pressure = new SanityPressureService(harness.character, harness.ledger, sessionModel);
  harness.effortModel = effortModel;
  harness.routineCost = jest.fn(async () => 0);
  harness.effort = new EffortService(
    harness.character,
    harness.ledger,
    harness.energy,
    harness.dayEnergy,
    harness.durability,
    taskRepository,
    { energyCostOn: harness.routineCost } as any,
    effortModel,
    sessionModel,
  );
  harness.lockModel = conn.model<SourceLock>(SourceLock.name, SourceLockSchema);
  harness.passModel = conn.model<RewardPass>(RewardPass.name, RewardPassSchema);
  await harness.passModel.syncIndexes();
  harness.routineBlocks = [];
  harness.closings = new Map();
  harness.lock = new SourceLockService(
    harness.lockModel,
    rewardModel,
    harness.ledger,
    harness.character,
    harness.energy,
    { inForce: async () => harness.routineBlocks } as any,
    { closedAtOf: async () => harness.closings } as any,
    settingsService as any,
  );
  harness.passes = new RewardPassesService(harness.passModel, rewardModel, harness.ledger, harness.lock);
  harness.rewards = new RewardsService(
    rewardModel,
    harness.ledger,
    harness.character,
    harness.lock,
    harness.passes,
  );
  harness.cycles = new CyclesService(
    cycleModel,
    projectRepository,
    taskRepository,
    sessionModel,
    ledgerModel,
    harness.ledger,
    harness.character,
    bus,
  );
  harness.loot = new LootService(lootModel, new TemplatesService(templateModel));
  harness.playerXpImport = new PlayerXpImportService(oldXpModel, oldCheckinModel, harness.ledger);
  harness.listener = new GameEventsListener(
    harness.ledger,
    harness.character,
    harness.hp,
    harness.consistency,
    harness.anchors,
    harness.durability,
    harness.pressure,
    harness.effort,
    bus,
  );
  harness.backfill = new GameBackfillService(taskRepository, harness.listener, harness.character);

  harness.reset = async () => {
    touched.clear();
    harness.anchors.meals = { ate: 0, skipped: 0 };
    await Promise.all([
      harness.absenceModel.deleteMany({}),
      ledgerModel.deleteMany({}),
      stateModel.deleteMany({}),
      taskModel.deleteMany({}),
      rewardModel.deleteMany({}),
      projectModel.deleteMany({}),
      sessionModel.deleteMany({}),
      templateModel.deleteMany({}),
      cycleModel.deleteMany({}),
      lootModel.deleteMany({}),
      oldXpModel.deleteMany({}),
      oldCheckinModel.deleteMany({}),
      durabilitySignalModel.deleteMany({}),
      vitalEventModel.deleteMany({}),
      effortModel.deleteMany({}),
      harness.lockModel.deleteMany({}),
      harness.passModel.deleteMany({}),
    ]);
    harness.routineBlocks = [];
    harness.closings = new Map();
    emitter.emit.mockReset();
    emitter.emitAsync.mockClear();
    harness.routineCost.mockReset().mockResolvedValue(0);
    harness.settings = { ...WITH_PENALTIES };
  };
  harness.stop = async () => {
    await conn.close();
    await server.stop();
  };
  return harness;
}
