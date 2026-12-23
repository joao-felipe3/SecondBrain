import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamificationModule } from '../gamification/gamification.module';
import { PomodoroModule } from '../pomodoro/pomodoro.module';
import { SettingsModule } from '../settings/settings.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { JournalController } from './journal.controller';
import { JournalEventsListener } from './listeners/journal-events.listener';
import { TaskHistory, TaskHistorySchema } from './schemas/task-history.schema';
import { JournalService } from './services/journal.service';
import { TaskHistoryService } from './services/task-history.service';

/** Diário de treino e história das tarefas (Fase 15B, Fatia 1). */
@Module({
  imports: [
    GamificationModule,
    PomodoroModule,
    SettingsModule,
    TaskStoreModule,
    MongooseModule.forFeature([{ name: TaskHistory.name, schema: TaskHistorySchema }]),
  ],
  controllers: [JournalController],
  providers: [JournalEventsListener, JournalService, TaskHistoryService],
  exports: [JournalService, TaskHistoryService],
})
export class JournalModule {}
