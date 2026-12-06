import { TaskDependency, TaskDependencySchema } from '../tasks/schemas/task-dependency.schema';
import { Module } from '@nestjs/common';
import { ProjectsService } from './projects.service';
import { MongooseModule } from '@nestjs/mongoose';
import { ProjectStoreModule } from './repositories/project-store.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { TasksModule } from '../tasks/tasks.module';
import { ProjectWaveSchema } from './schemas/project-wave.schema';
import { ProjectWave } from './schemas/project-wave.schema';
import { RiskSchema } from './schemas/risk.schema';
import { Risk } from './schemas/risk.schema';
import { ProjectProgress, ProjectProgressSchema } from './schemas/project-progress.schema';
import { WaveAndRiskController } from './controllers/wave-and-risk.controller';
import { ProjectsCoreController } from './controllers/projects-core.controller';
import { ProjectsPlanningController } from './controllers/projects-planning.controller';
import { ProjectsWbsController } from './controllers/projects-wbs.controller';
import { ProjectsVisualizationController } from './controllers/projects-visualization.controller';
import { CalendarController } from './controllers/calendar.controller';
import { CalendarWavesService } from './services/calendar';
import { WBSNodeSchema } from './schemas/wbs-node.schema';

// Category Services
import { EVMProgressService } from './services/evm';
import {
  PlanningService,
  RollingWaveService,
  RollingWavePlanningService,
  WaveDetailingService,
  WaveSliceTasksService,
  PaceService,
  WaveSpreadService,
  YearlyGoalSuggestionService,
} from './services/strategy';
import {
  RiskService,
  RiskProjectService,
  RiskResponseService,
  LeafTasksBufferService,
  ProjectStatsService,
  StudySessionService,
} from './services/execution';
import { GanttService, PertDiagramService } from './services/visualization';
import {
  WBSService,
  MonotonyService,
  ThemeExtractionService,
  CacheService,
  WbsValidationService,
  WbsPersistenceService,
  WbsGenerationService,
  AuditService,
  TaskConversionService,
  ConfigService,
  WbsConversionOrchestrationService,
} from './services/wbs';
import {
  DraftGenerationService,
  DraftPlanGenerationService,
  DraftSinglePassGenerationService,
  DraftWithPlanGenerationService,
  DraftProcessingService,
  DraftDetailsEnrichmentService,
} from './services/drafts';

import { SettingsModule } from '../settings/settings.module';
import { DayPlanService } from './services/planning/day-plan.service';
import { WeeklyReviewService } from './services/planning/weekly-review.service';
import { WeeklyReviewController } from './controllers/weekly-review.controller';
import { PomodoroSession, PomodoroSessionSchema } from '../pomodoro/pomodoro-session.schema';
import { DayPlanController } from './controllers/day-plan.controller';
import { TaskEventsListener } from './listeners/task-events.listener';
import { CycleEventsListener } from './listeners/cycle-events.listener';

const projectMongooseFeature = MongooseModule.forFeature([
  { name: ProjectWave.name, schema: ProjectWaveSchema },
  { name: Risk.name, schema: RiskSchema },
  { name: ProjectProgress.name, schema: ProjectProgressSchema },
  { name: 'WBSNode', schema: WBSNodeSchema },
  { name: TaskDependency.name, schema: TaskDependencySchema },
  { name: PomodoroSession.name, schema: PomodoroSessionSchema },
]);

@Module({
  imports: [TasksModule, TaskStoreModule, ProjectStoreModule, SettingsModule, projectMongooseFeature],
  controllers: [
    ProjectsCoreController,
    ProjectsPlanningController,
    ProjectsWbsController,
    ProjectsVisualizationController,
    WaveAndRiskController,
    CalendarController,
    DayPlanController,
    WeeklyReviewController,
  ],
  providers: [
    ProjectsService,
    PlanningService,
    EVMProgressService,
    RollingWaveService,
    RollingWavePlanningService,
    WaveDetailingService,
    WaveSliceTasksService,
    PaceService,
    WaveSpreadService,
    DayPlanService,
    WeeklyReviewService,
    YearlyGoalSuggestionService,
    RiskService,
    RiskProjectService,
    RiskResponseService,
    LeafTasksBufferService,
    ProjectStatsService,
    StudySessionService,
    CalendarWavesService,
    WBSService,
    MonotonyService,
    ThemeExtractionService,
    CacheService,
    WbsValidationService,
    WbsPersistenceService,
    WbsGenerationService,
    AuditService,
    TaskConversionService,
    DraftGenerationService,
    DraftPlanGenerationService,
    DraftSinglePassGenerationService,
    DraftWithPlanGenerationService,
    DraftProcessingService,
    DraftDetailsEnrichmentService,
    ConfigService,
    WbsConversionOrchestrationService,
    GanttService,
    PertDiagramService,
    TaskEventsListener,
    CycleEventsListener,
  ],
  exports: [
    projectMongooseFeature,
    ProjectStoreModule,
    ProjectsService,
    PlanningService,
    WBSService,
    WbsValidationService,
    TaskConversionService,
    AuditService,
    RollingWaveService,
    RollingWavePlanningService,
    RiskService,
    ProjectStatsService,
    EVMProgressService,
    GanttService,
    PertDiagramService,
  ],
})
export class ProjectsModule {}
