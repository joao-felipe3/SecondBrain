import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamificationModule } from '../gamification/gamification.module';
import { MonitoringModule } from '../monitoring/monitoring.module';
import { NotificationsPushModule } from '../notifications-push/notifications-push.module';
import { RecoveryModule } from '../recovery/recovery.module';
import { RoutineModule } from '../routine/routine.module';
import { SettingsModule } from '../settings/settings.module';
import { AnchorNoticesService } from './anchor-notices.service';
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
    RecoveryModule,
    RoutineModule,
    SettingsModule,
    MongooseModule.forFeature([{ name: RunningSession.name, schema: RunningSessionSchema }]),
  ],
  controllers: [RunningSessionsController],
  providers: [AnchorNoticesService, RunningSessionsService, VigilNoticesService],
})
export class ClosedAppNoticesModule {}
