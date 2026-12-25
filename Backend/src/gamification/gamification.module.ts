// Gamificação (Fase 6). Só escuta eventos: `tasks`, `pomodoro` e `projects` nunca chamam este módulo.
// Todos os imports ficam no topo (um import abaixo de um `const` derruba o servidor; veja o teste que carrega o módulo).
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SettingsModule } from '../settings/settings.module';
import { TemplatesModule } from '../templates/templates.module';
import { ProjectStoreModule } from '../projects/repositories/project-store.module';
import { PomodoroModule } from '../pomodoro/pomodoro.module';
import { Checkin, CheckinSchema, XpEntry, XpEntrySchema } from '../player/player.schema';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { RoutineModule } from '../routine/routine.module';
import { GameLedgerEntry, GameLedgerSchema } from './schemas/game-ledger.schema';
import { CharacterState, CharacterStateSchema } from './schemas/character-state.schema';
import { GameLedgerService } from './services/game-ledger.service';
import { ContractRewardsService } from './services/contract-rewards.service';
import { CharacterService } from './services/character.service';
import { GameBackfillService } from './services/backfill.service';
import { HpService } from './services/hp.service';
import { ConsistencyService } from './services/consistency.service';
import { CyclesService } from './services/cycles.service';
import { LootService } from './services/loot.service';
import { PlayerXpImportService } from './services/player-xp-import.service';
import { GameCycle, GameCycleSchema } from './schemas/game-cycle.schema';
import { GameLoot, GameLootSchema } from './schemas/game-loot.schema';
import { CyclesController, LootController } from './controllers/cycles-loot.controller';
import { RewardsService } from './services/rewards.service';
import { SourceLockService } from './services/source-lock.service';
import { RewardPassesService } from './services/reward-passes.service';
import { SourceLock, SourceLockSchema } from './schemas/source-lock.schema';
import { RewardPass, RewardPassSchema } from './schemas/reward-pass.schema';
import { GameReward, GameRewardSchema } from './schemas/game-reward.schema';
import { RewardsController } from './controllers/rewards.controller';
import { GameEventsListener } from './listeners/game-events.listener';
import { CharacterController } from './controllers/character.controller';
import { GameController } from './controllers/game.controller';
import { DurabilitySignal, DurabilitySignalSchema } from './schemas/durability-signal.schema';
import { DurabilityService } from './services/durability.service';
import { DayEnergyService } from './services/day-energy.service';
import { DurabilityController } from './controllers/durability.controller';
import { EnergyReaderService } from './services/energy-reader.service';
import { VitalEvent, VitalEventSchema } from './schemas/vital-event.schema';
import { VitalLogService } from './services/vital-log.service';
import { VitalsService } from './services/vitals.service';
import { SanityPressureService } from './services/sanity-pressure.service';
import { EffortService } from './services/effort.service';
import { EffortController } from './controllers/effort.controller';
import { EffortLog, EffortLogSchema } from './schemas/effort-log.schema';
import { SkillTreeService } from './services/skill-tree.service';

const gameMongooseFeature = MongooseModule.forFeature([
  { name: GameLedgerEntry.name, schema: GameLedgerSchema },
  { name: CharacterState.name, schema: CharacterStateSchema },
  { name: GameReward.name, schema: GameRewardSchema },
  { name: GameCycle.name, schema: GameCycleSchema },
  { name: GameLoot.name, schema: GameLootSchema },
  { name: XpEntry.name, schema: XpEntrySchema },
  { name: Checkin.name, schema: CheckinSchema },
  { name: DurabilitySignal.name, schema: DurabilitySignalSchema },
  { name: VitalEvent.name, schema: VitalEventSchema },
  { name: EffortLog.name, schema: EffortLogSchema },
  { name: SourceLock.name, schema: SourceLockSchema },
  { name: RewardPass.name, schema: RewardPassSchema },
]);

@Module({
  imports: [
    SettingsModule,
    TemplatesModule,
    TaskStoreModule,
    // o Combo X2 pergunta quando a âncora foi tocada; o esforço soma o custo dos blocos do dia
    RoutineModule,
    ProjectStoreModule,
    // as sessões de pomodoro são do PomodoroModule; os ciclos só as leem
    PomodoroModule,
    gameMongooseFeature,
  ],
  controllers: [
    CharacterController,
    GameController,
    RewardsController,
    CyclesController,
    LootController,
    DurabilityController,
    EffortController,
  ],
  providers: [
    GameLedgerService,
    CharacterService,
    HpService,
    ConsistencyService,
    DurabilityService,
    EnergyReaderService,
    VitalLogService,
    DayEnergyService,
    SkillTreeService,
    VitalsService,
    SanityPressureService,
    EffortService,
    ContractRewardsService,
    RewardsService,
    SourceLockService,
    RewardPassesService,
    CyclesService,
    LootService,
    PlayerXpImportService,
    GameBackfillService,
    GameEventsListener,
  ],
  exports: [
    GameLedgerService,
    CharacterService,
    HpService,
    ConsistencyService,
    DurabilityService,
    EnergyReaderService,
    VitalLogService,
    DayEnergyService,
    EffortService,
    ContractRewardsService,
    SkillTreeService,
    SourceLockService,
    RewardPassesService,
  ],
})
export class GamificationModule {}
