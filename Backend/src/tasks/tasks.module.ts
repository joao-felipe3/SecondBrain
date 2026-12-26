import { ConfigModule } from '@nestjs/config';
import { tasksConfig } from './config/tasks.config';
import { Debrief, DebriefSchema } from '../mirror/schemas/debrief.schema';
import { SettingsModule } from '../settings/settings.module';
import { Module } from '@nestjs/common';
import { TasksService } from './tasks.service';
import { ChecklistService } from './services/intelligence';
import { PertService, BufferService } from './services/analysis';
import {
  CPMService,
  CriticalPathReportService,
  DependencyCycleService,
  DependencyInferenceOrchestrator,
  DependencyInferenceService,
  TasksHierarchyService,
} from './services/dependencies';
import { TasksController } from './tasks.controller';
import { CPMController } from './controllers/cpm.controller';
import { BufferController } from './controllers/buffer.controller';
import { HabitsController } from './controllers/habits.controller';
import { MongooseModule } from '@nestjs/mongoose';
import { TaskStoreModule } from './repositories/task-store.module';
import { ProjectStoreModule } from '../projects/repositories/project-store.module';
import { TaskDependencySchema } from './schemas/task-dependency.schema';
import { TaskDependency } from './schemas/task-dependency.schema';
import { ProjectBufferSchema, ProjectBuffer } from './schemas/project-buffer.schema';
import { TaskCompletionFeedbackSchema } from './schemas/task-completion-feedback.schema';
import { FeedbackService } from './services/intelligence';
import {
  TasksRecurringService,
  TasksInputService,
  TasksCompletionService,
  TasksWriteService,
  TaskQueryService,
} from './services/workflow';
import {
  TasksAiSuggestionsService,
  ChecklistOperationsService,
  TasksAiSuggestionsLoopRunner,
  TaskAiAssistantService,
} from './services/intelligence';
import { TasksHabitsService } from './services/monitoring';
import { TasksMetricsService, TasksPertService } from './services/analysis';
import { TaskAlertSchema } from './schemas/task-alert.schema';
import { AlertsService, DeviationDetectionService } from './services/monitoring';
import { AlertsController } from './controllers/alerts.controller';
import { CognitiveTasksController } from './controllers/cognitive-tasks.controller';
import { EstimationBiasService, FlowAdvisorService, ZeigarnikService } from './services/cognitive';
import { PomodoroModule } from '../pomodoro/pomodoro.module';
import { AiBudgetAlertListener } from './listeners/ai-budget-alert.listener';
import { BackupAlertListener } from './listeners/backup-alert.listener';
import { DeviationAlertListener } from './listeners/deviation-alert.listener';
import { DependencyCleanupListener } from './listeners/dependency-cleanup.listener';
import { TaskImpactController } from './controllers/task-impact.controller';
import { TaskArchiveController } from './controllers/task-archive.controller';
import { TaskWaitingController } from './controllers/task-waiting.controller';
import { TaskWaitingService } from './services/workflow/task-waiting.service';
import { TaskArchiveService } from './services/workflow/task-archive.service';
import { TaskImpactService } from './services/dependencies/task-impact.service';
import { RecurringHabitListener } from './listeners/recurring-habit.listener';
import { RepeatTaskListener } from './listeners/repeat-task.listener';
import { WeeklyGoalCarryService } from './services/workflow/weekly-goal-carry.service';
import { TasksRepeatService } from './services/workflow/repeat.service';

const mongooseFeature = MongooseModule.forFeature([
  { name: TaskDependency.name, schema: TaskDependencySchema },
  { name: ProjectBuffer.name, schema: ProjectBufferSchema },
  { name: 'TaskCompletionFeedback', schema: TaskCompletionFeedbackSchema },
  { name: 'TaskAlert', schema: TaskAlertSchema },
  // só leitura: o motivo do desvio ajusta as previsões (Fase 15B, item 20)
  { name: Debrief.name, schema: DebriefSchema },
]);

@Module({
  imports: [
    mongooseFeature,
    // configuração do módulo agrupada com registerAs (Fase 7, onda B)
    ConfigModule.forFeature(tasksConfig),
    TaskStoreModule,
    ProjectStoreModule,
    SettingsModule,
    PomodoroModule,
  ],
  controllers: [
    CognitiveTasksController,
    TasksController,
    CPMController,
    TaskImpactController,
    TaskArchiveController,
    TaskWaitingController,
    BufferController,
    HabitsController,
    AlertsController,
  ],
  providers: [
    TasksService,
    ChecklistService,
    TasksInputService,
    TasksAiSuggestionsService,
    TasksAiSuggestionsLoopRunner,
    TasksHabitsService,
    TasksMetricsService,
    TasksHierarchyService,
    ChecklistOperationsService,
    TaskAiAssistantService,
    TasksPertService,
    TasksWriteService,
    PertService,
    TasksCompletionService,
    CPMService,
    DependencyInferenceService,
    // o que saiu do CPMController (Fase 7, B-01)
    TaskQueryService,
    DependencyInferenceOrchestrator,
    DependencyCycleService,
    CriticalPathReportService,
    TaskImpactService,
    TaskArchiveService,
    TaskWaitingService,
    BufferService,
    FeedbackService,
    AlertsService,
    DeviationDetectionService,
    TasksRecurringService,
    ZeigarnikService,
    FlowAdvisorService,
    EstimationBiasService,
    // ouvintes de domínio das tarefas (Fase 7, item 3)
    DeviationAlertListener,
    DependencyCleanupListener,
    AiBudgetAlertListener,
    BackupAlertListener,
    RecurringHabitListener,
    WeeklyGoalCarryService,
    TasksRepeatService,
    RepeatTaskListener,
  ],
  exports: [
    mongooseFeature,
    TaskQueryService,
    TasksService,
    ChecklistService,
    TasksInputService,
    TasksAiSuggestionsService,
    TasksHabitsService,
    TasksMetricsService,
    TasksHierarchyService,
    ChecklistOperationsService,
    TaskAiAssistantService,
    TasksPertService,
    TasksWriteService,
    PertService,
    TasksCompletionService,
    CPMService,
    DependencyInferenceService,
    BufferService,
    FeedbackService,
    AlertsService,
    DeviationDetectionService,
    TasksRecurringService,
    ZeigarnikService,
    FlowAdvisorService,
    EstimationBiasService,
    TaskStoreModule,
    ProjectStoreModule,
  ],
})
export class TasksModule {}
