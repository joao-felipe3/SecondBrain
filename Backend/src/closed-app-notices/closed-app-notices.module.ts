import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamificationModule } from '../gamification/gamification.module';
import { MonitoringModule } from '../monitoring/monitoring.module';
import { NotificationsPushModule } from '../notifications-push/notifications-push.module';
import { NutritionModule } from '../nutrition/nutrition.module';
import { RecoveryModule } from '../recovery/recovery.module';
import { RelationshipsModule } from '../relationships/relationships.module';
import { RoutineModule } from '../routine/routine.module';
import { SettingsModule } from '../settings/settings.module';
import { TasksModule } from '../tasks/tasks.module';
import { AnchorNoticesService } from './anchor-notices.service';
import { CommitmentNoticesService } from './commitment-notices.service';
import { KitchenNoticesService } from './kitchen-notices.service';
import { NoticeActionsController } from './notice-actions.controller';
import { NoticeActionsService } from './notice-actions.service';
import { NoticeKey, NoticeKeySchema } from './notice-key.schema';
import { RelationshipNoticesService } from './relationship-notices.service';
import { RunningSession, RunningSessionSchema } from './running-session.schema';
import { RunningSessionsController } from './running-sessions.controller';
import { RunningSessionsService } from './running-sessions.service';
import { VigilNoticesService } from './vigil-notices.service';

/** O que o servidor avisa sozinho, com o app fechado. Fica por cima dos módulos de cada assunto, que não o conhecem. */
@Module({
  imports: [
    GamificationModule,
    MonitoringModule,
    NotificationsPushModule,
    NutritionModule,
    RecoveryModule,
    RelationshipsModule,
    RoutineModule,
    SettingsModule,
    TasksModule,
    MongooseModule.forFeature([
      { name: RunningSession.name, schema: RunningSessionSchema },
      { name: NoticeKey.name, schema: NoticeKeySchema },
    ]),
  ],
  controllers: [RunningSessionsController, NoticeActionsController],
  providers: [
    AnchorNoticesService,
    CommitmentNoticesService,
    KitchenNoticesService,
    NoticeActionsService,
    RelationshipNoticesService,
    RunningSessionsService,
    VigilNoticesService,
  ],
})
export class ClosedAppNoticesModule {}
