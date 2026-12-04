// Gamificação (Fase 6). Só escuta eventos: `tasks`, `pomodoro` e `projects` nunca chamam este módulo.
// Todos os imports ficam no topo (um import abaixo de um `const` derruba o servidor; veja o teste que carrega o módulo).
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SettingsModule } from '../settings/settings.module';
import { TaskSchema } from '../tasks/schemas/task.schema';
import { GameLedgerEntry, GameLedgerSchema } from './schemas/game-ledger.schema';
import { CharacterState, CharacterStateSchema } from './schemas/character-state.schema';
import { GameLedgerService } from './services/game-ledger.service';
import { CharacterService } from './services/character.service';
import { GameBackfillService } from './services/backfill.service';
import { HpService } from './services/hp.service';
import { ConsistencyService } from './services/consistency.service';
import { RewardsService } from './services/rewards.service';
import { GameReward, GameRewardSchema } from './schemas/game-reward.schema';
import { RewardsController } from './controllers/rewards.controller';
import { GameEventsListener } from './listeners/game-events.listener';
import { CharacterController } from './controllers/character.controller';
import { GameController } from './controllers/game.controller';

const gameMongooseFeature = MongooseModule.forFeature([
  { name: GameLedgerEntry.name, schema: GameLedgerSchema },
  { name: CharacterState.name, schema: CharacterStateSchema },
  { name: GameReward.name, schema: GameRewardSchema },
  { name: 'Task', schema: TaskSchema },
]);

@Module({
  imports: [SettingsModule, gameMongooseFeature],
  controllers: [CharacterController, GameController, RewardsController],
  providers: [
    GameLedgerService,
    CharacterService,
    HpService,
    ConsistencyService,
    RewardsService,
    GameBackfillService,
    GameEventsListener,
  ],
  exports: [GameLedgerService, CharacterService],
})
export class GamificationModule {}
