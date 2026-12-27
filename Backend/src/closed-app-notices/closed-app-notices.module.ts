import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { NotificationsPushModule } from '../notifications-push/notifications-push.module';
import { SettingsModule } from '../settings/settings.module';
import { RunningSession, RunningSessionSchema } from './running-session.schema';
import { RunningSessionsController } from './running-sessions.controller';
import { RunningSessionsService } from './running-sessions.service';

/** O que o servidor avisa sozinho, com o app fechado. Fica por cima dos módulos de cada assunto, que não o conhecem. */
@Module({
  imports: [
    NotificationsPushModule,
    SettingsModule,
    MongooseModule.forFeature([{ name: RunningSession.name, schema: RunningSessionSchema }]),
  ],
  controllers: [RunningSessionsController],
  providers: [RunningSessionsService],
})
export class ClosedAppNoticesModule {}
