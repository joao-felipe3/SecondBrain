import { QuickAddController } from './controllers/quick-add.controller';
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
import {
  RTMService,
  RTMWorkflowService,
  RTMCrudService,
  RTMAiService,
  RTMJourneyService,
  RTMValidationService,
  RTMScopeService,
} from './services/traceability';
import { RTMController } from './controllers/rtm.controller';
import { HabitsController } from './controllers/habits.controller';
import { MongooseModule } from '@nestjs/mongoose';
import { TaskStoreModule } from './repositories/task-store.module';
import { ProjectStoreModule } from '../projects/repositories/project-store.module';
import { TaskDependencySchema } from './schemas/task-dependency.schema';
import { TaskDependency } from './schemas/task-dependency.schema';
import { ProjectBufferSchema, ProjectBuffer } from './schemas/project-buffer.schema';
import { RequirementSchema, Requirement } from './schemas/requirement.schema';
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
} from './services/intelligence';
import { TasksHabitsService } from './services/monitoring';
import { TasksMetricsService, TasksPertService } from './services/analysis';
import { WBSNodeSchema } from '../projects/schemas/wbs-node.schema';
import { ProjectWave, ProjectWaveSchema } from '../projects/schemas/project-wave.schema';
import { TaskAlertSchema } from './schemas/task-alert.schema';
import { AlertsService, DeviationDetectionService } from './services/monitoring';
import { AlertsController } from './controllers/alerts.controller';
import { DeviationAlertListener } from './listeners/deviation-alert.listener';
import { RecurringHabitListener } from './listeners/recurring-habit.listener';

import { ProjectProgress, ProjectProgressSchema } from '../projects/schemas/project-progress.schema';

const mongooseFeature = MongooseModule.forFeature([
  { name: TaskDependency.name, schema: TaskDependencySchema },
  { name: ProjectBuffer.name, schema: ProjectBufferSchema },
  { name: Requirement.name, schema: RequirementSchema },
  { name: 'TaskCompletionFeedback', schema: TaskCompletionFeedbackSchema },
  { name: 'TaskAlert', schema: TaskAlertSchema },
  // RTM rastreia a jornada contra os pacotes da WBS e as ondas
  { name: 'WBSNode', schema: WBSNodeSchema },
  { name: ProjectWave.name, schema: ProjectWaveSchema },
  // sessões registradas à mão contam como feito no equilíbrio da jornada
  { name: ProjectProgress.name, schema: ProjectProgressSchema },
]);

@Module({
  imports: [mongooseFeature, TaskStoreModule, ProjectStoreModule, SettingsModule],
  controllers: [
    TasksController,
    QuickAddController,
    CPMController,
    BufferController,
    RTMController,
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
    BufferService,
    RTMService,
    RTMWorkflowService,
    RTMCrudService,
    RTMAiService,
    RTMJourneyService,
    RTMValidationService,
    RTMScopeService,
    FeedbackService,
    AlertsService,
    DeviationDetectionService,
    TasksRecurringService,
    // ouvintes de domínio das tarefas (Fase 7, item 3)
    DeviationAlertListener,
    RecurringHabitListener,
  ],
  exports: [
    mongooseFeature,
    TasksService,
    ChecklistService,
    TasksInputService,
    TasksAiSuggestionsService,
    TasksHabitsService,
    TasksMetricsService,
    TasksHierarchyService,
    ChecklistOperationsService,
    TasksPertService,
    TasksWriteService,
    PertService,
    TasksCompletionService,
    CPMService,
    DependencyInferenceService,
    BufferService,
    RTMService,
    RTMCrudService,
    RTMAiService,
    RTMJourneyService,
    RTMValidationService,
    RTMScopeService,
    FeedbackService,
    AlertsService,
    DeviationDetectionService,
    TasksRecurringService,
    TaskStoreModule,
    ProjectStoreModule,
  ],
})
export class TasksModule {}
