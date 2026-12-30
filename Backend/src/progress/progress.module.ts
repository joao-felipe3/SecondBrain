import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AiTasksModule } from '../ai/ai-tasks.module';
import { GamificationModule } from '../gamification/gamification.module';
import { PomodoroModule } from '../pomodoro/pomodoro.module';
import { RoutineModule } from '../routine/routine.module';
import { AppChangesModule } from '../shared/app-changes/app-changes.module';
import { SettingsModule } from '../settings/settings.module';
import { TasksModule } from '../tasks/tasks.module';
import { ProgressEventsListener } from './listeners/progress-events.listener';
import { ProgressController } from './progress.controller';
import { ProgressSuggestion, ProgressSuggestionSchema } from './schemas/progress-suggestion.schema';
import { TaskLink, TaskLinkSchema } from './schemas/task-link.schema';
import { AutoRule, AutoRuleSchema } from './schemas/auto-rule.schema';
import { AutoRulesService } from './services/auto-rules.service';
import { CalendarProgressService } from './services/calendar-progress.service';
import { GithubProgressService } from './services/github-progress.service';
import { GuardianProgressService } from './services/guardian-progress.service';
import { ProgressLearningService } from './services/progress-learning.service';
import { StudyProgressService } from './services/study-progress.service';
import { SuggestionsService } from './services/suggestions.service';
import { TaskProgressService } from './services/task-progress.service';
import { TaskLinksService } from './services/task-links.service';

/** Progresso automático (Fase 15A): vínculos das tarefas e sugestões deduzidas deles (ADR-024). */
@Module({
  imports: [
    AiTasksModule,
    AppChangesModule,
    GamificationModule,
    PomodoroModule,
    RoutineModule,
    SettingsModule,
    TasksModule,
    MongooseModule.forFeature([
      { name: AutoRule.name, schema: AutoRuleSchema },
      { name: ProgressSuggestion.name, schema: ProgressSuggestionSchema },
      { name: TaskLink.name, schema: TaskLinkSchema },
    ]),
  ],
  controllers: [ProgressController],
  providers: [
    AutoRulesService,
    ProgressLearningService,
    TaskProgressService,
    CalendarProgressService,
    GithubProgressService,
    GuardianProgressService,
    StudyProgressService,
    ProgressEventsListener,
    SuggestionsService,
    TaskLinksService,
  ],
  exports: [GuardianProgressService, SuggestionsService, TaskLinksService],
})
export class ProgressModule {}
