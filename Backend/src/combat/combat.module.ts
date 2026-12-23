import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../shared/auth/auth.module';
import { GamificationModule } from '../gamification/gamification.module';
import { NotificationsPushModule } from '../notifications-push/notifications-push.module';
import { ProjectStoreModule } from '../projects/repositories/project-store.module';
import { RpgModule } from '../rpg/rpg.module';
import { SettingsModule } from '../settings/settings.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { CombatController } from './combat.controller';
import { CombatGateway } from './combat.gateway';
import { GithubWebhookController } from './github-webhook.controller';
import { CombatEventsListener } from './listeners/combat-events.listener';
import { CombatSession, CombatSessionSchema } from './schemas/combat-session.schema';
import { CriticalStrikeLog, CriticalStrikeLogSchema } from './schemas/critical-strike-log.schema';
import { CombatRealtimeBus } from './services/combat-realtime.bus';
import { CombatService } from './services/combat.service';
import { CriticalStrikeService } from './services/critical-strike.service';
import { RogueliteService } from './services/roguelite.service';
import { ThreatScannerService } from './services/threat-scanner.service';

@Module({
  imports: [
    AuthModule,
    GamificationModule,
    NotificationsPushModule,
    ProjectStoreModule,
    RpgModule,
    SettingsModule,
    TaskStoreModule,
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
    ThreatScannerService,
    RogueliteService,
    CombatGateway,
    CombatEventsListener,
  ],
  exports: [CombatService, CriticalStrikeService, ThreatScannerService, RogueliteService],
})
export class CombatModule {}
