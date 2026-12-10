import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamificationModule } from '../gamification/gamification.module';
import { ProjectStoreModule } from '../projects/repositories/project-store.module';
import { RpgModule } from '../rpg/rpg.module';
import { CombatController } from './combat.controller';
import { CombatGateway } from './combat.gateway';
import { GithubWebhookController } from './github-webhook.controller';
import { CombatEventsListener } from './listeners/combat-events.listener';
import { CombatSession, CombatSessionSchema } from './schemas/combat-session.schema';
import {
  CriticalStrikeLog,
  CriticalStrikeLogSchema,
} from './schemas/critical-strike-log.schema';
import { CombatRealtimeBus } from './services/combat-realtime.bus';
import { CombatService } from './services/combat.service';
import { CriticalStrikeService } from './services/critical-strike.service';

@Module({
  imports: [
    GamificationModule,
    ProjectStoreModule,
    RpgModule,
    MongooseModule.forFeature([
      { name: CombatSession.name, schema: CombatSessionSchema },
      { name: CriticalStrikeLog.name, schema: CriticalStrikeLogSchema },
    ]),
  ],
  controllers: [CombatController, GithubWebhookController],
  providers: [
    CombatRealtimeBus,
    CombatService,
    CriticalStrikeService,
    CombatGateway,
    CombatEventsListener,
  ],
  exports: [CombatService, CriticalStrikeService],
})
export class CombatModule {}
