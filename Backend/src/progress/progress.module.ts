import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AiTasksModule } from '../ai/ai-tasks.module';
import { GamificationModule } from '../gamification/gamification.module';
import { PomodoroModule } from '../pomodoro/pomodoro.module';
import { RoutineModule } from '../routine/routine.module';
import { SettingsModule } from '../settings/settings.module';
import { TasksModule } from '../tasks/tasks.module';
import { ProgressEventsListener } from './listeners/progress-events.listener';
import { ProgressController } from './progress.controller';
import { ProgressSuggestion, ProgressSuggestionSchema } from './schemas/progress-suggestion.schema';
import { TaskLink, TaskLinkSchema } from './schemas/task-link.schema';
import { CalendarProgressService } from './services/calendar-progress.service';
import { GithubProgressService } from './services/github-progress.service';
import { GuardianProgressService } from './services/guardian-progress.service';
import { SuggestionsService } from './services/suggestions.service';
import { TaskLinksService } from './services/task-links.service';

/** Progresso automático (Fase 15A): vínculos das tarefas e sugestões deduzidas deles (ADR-024). */
@Module({
  imports: [
    AiTasksModule,
    GamificationModule,
    PomodoroModule,
    RoutineModule,
    SettingsModule,
    TasksModule,
    MongooseModule.forFeature([
      { name: ProgressSuggestion.name, schema: ProgressSuggestionSchema },
      { name: TaskLink.name, schema: TaskLinkSchema },
    ]),
  ],
  controllers: [ProgressController],
  providers: [
    CalendarProgressService,
    GithubProgressService,
    GuardianProgressService,
    ProgressEventsListener,
    SuggestionsService,
    TaskLinksService,
  ],
  exports: [GuardianProgressService, SuggestionsService, TaskLinksService],
})
export class ProgressModule {}
