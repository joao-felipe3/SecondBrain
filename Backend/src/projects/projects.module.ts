import { Module } from '@nestjs/common';
import { ProjectsService } from './projects.service';
import { MongooseModule } from '@nestjs/mongoose';
import { MemoryModule } from '../memory/memory.module';
import { TaskLink, TaskLinkSchema } from '../progress/schemas/task-link.schema';
import { AppChangesModule } from '../shared/app-changes/app-changes.module';
import { JobsModule } from '../shared/jobs/jobs.module';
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
import {
  ProjectMaterial,
  ProjectMaterialSchema,
  ProjectMaterialChunk,
  ProjectMaterialChunkSchema,
} from './schemas/project-material.schema';
import { ProjectResult, ProjectResultSchema } from './schemas/project-result.schema';
import { ProjectPlanReview, ProjectPlanReviewSchema } from './schemas/project-plan-review.schema';
import { PlanReviewController } from './controllers/plan-review.controller';
import { PlanReviewService } from './services/review/plan-review.service';
import { CalibrationService } from './services/review/calibration.service';
import { WbsDraftService } from './services/wbs/core/wbs-draft.service';
import { AgentRun, AgentRunSchema } from './agent/agent-run.schema';
import { AgentRunStore, MongooseAgentRunStore } from './agent/agent-run.store';
import { AgentRunService } from './agent/agent-run.service';
import { AgentApproveService } from './agent/agent-approve.service';
import { AgentController } from './agent/agent.controller';
import { AGENT_STEPS, type AgentStep } from './agent/agent.types';
import { ObserverController } from './observer/observer.controller';
import { ObserverService } from './observer/observer.service';
import { AgentQuestionsController } from './agent/agent-questions.controller';
import { AgentQuestionsService } from './agent/agent-questions.service';
import { SmartStep } from './agent/steps/smart.step';
import { WbsStep } from './agent/steps/wbs.step';
import { WbsThemeMapStep } from './agent/steps/wbs-theme-map.step';
import { WavesStep } from './agent/steps/waves.step';
import { PaceStep } from './agent/steps/pace.step';
import { RisksStep } from './agent/steps/risks.step';
import { CalibrationStep } from './agent/steps/calibration.step';
import { AutonomousResearchStep } from './agent/steps/autonomous-research.step';
import { MethodResearchService } from './services/review/method-research.service';
import { NormsChecklistService } from './services/review/norms-checklist.service';
import { ProjectResultsService } from './services/review/project-results.service';
import { ProjectMaterialsController } from './controllers/project-materials.controller';
import { ProjectMaterialsService } from './services/materials/project-materials.service';
import { MaterialTopicsService } from './services/materials/material-topics.service';
import { ProjectChatController } from './chat/project-chat.controller';
import { LinkedContextService } from './chat/linked-context.service';
import { ProjectChatService } from './chat/project-chat.service';
import { ProjectSourcesController } from './controllers/project-sources.controller';
import { ProjectChatMessage, ProjectChatMessageSchema } from './schemas/project-chat-message.schema';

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
import { GamificationModule } from '../gamification/gamification.module';
import { DayPlanService } from './services/planning/day-plan.service';
import { WeekFitService } from './services/planning/week-fit.service';
import { NightPlan, NightPlanSchema } from './schemas/night-plan.schema';
import { NightPlanService } from './services/planning/night-plan.service';
import { WeekAdjustment, WeekAdjustmentSchema } from './schemas/week-adjustment.schema';
import { NarrativeProgressService } from './services/planning/narrative-progress.service';
import { WeeklyReviewService } from './services/planning/weekly-review.service';
import { WeeklyReviewController } from './controllers/weekly-review.controller';
import { PomodoroModule } from '../pomodoro/pomodoro.module';
import { RoutineModule } from '../routine/routine.module';
import { CyclePlanModule } from '../mirror/cycle-plan.module';
import { TrainingModule } from '../training/training.module';
import { FlowLevelingModule } from '../mirror/flow-leveling.module';
import { LightWeekModule } from '../mirror/light-week.module';
import { DayPlanController } from './controllers/day-plan.controller';
import { TaskEventsListener } from './listeners/task-events.listener';
import { CycleEventsListener } from './listeners/cycle-events.listener';
import { DraftsAiService } from './services/drafts/drafts-ai.service';
import { PromptBuilderService } from './services/drafts/prompt-builder.service';
import { RollingWaveAIService } from './services/strategy/rolling-wave-ai.service';
import { WbsAiService } from './services/wbs/core/wbs-ai.service';

const projectMongooseFeature = MongooseModule.forFeature([
  { name: ProjectWave.name, schema: ProjectWaveSchema },
  { name: Risk.name, schema: RiskSchema },
  { name: ProjectProgress.name, schema: ProjectProgressSchema },
  { name: 'WBSNode', schema: WBSNodeSchema },
  { name: ProjectMaterial.name, schema: ProjectMaterialSchema },
  { name: ProjectChatMessage.name, schema: ProjectChatMessageSchema },
  { name: ProjectMaterialChunk.name, schema: ProjectMaterialChunkSchema },
  { name: ProjectResult.name, schema: ProjectResultSchema },
  { name: ProjectPlanReview.name, schema: ProjectPlanReviewSchema },
  { name: AgentRun.name, schema: AgentRunSchema },
  { name: WeekAdjustment.name, schema: WeekAdjustmentSchema },
  { name: NightPlan.name, schema: NightPlanSchema },
  // os lugares de trabalho são do ProgressModule; a conversa do projeto só os lê
  { name: TaskLink.name, schema: TaskLinkSchema },
]);

@Module({
  imports: [
    AppChangesModule,
    JobsModule,
    MemoryModule,
    TasksModule,
    TaskStoreModule,
    ProjectStoreModule,
    SettingsModule,
    // as sessões de pomodoro são do PomodoroModule; a revisão semanal só as lê
    PomodoroModule,
    // a rotina do usuário define a capacidade do dia no plano (Fase 9)
    RoutineModule,
    // o Radar de Ameaça (Skill Tree) muda a ordem do plano do dia
    GamificationModule,
    // a semana leve aceita no painel de carga encolhe o plano (Fase 15B)
    LightWeekModule,
    // os projetos do plano de algumas semanas sobem um pouco no Plano do dia (Fase 15B)
    CyclePlanModule,
    // nivelamento de Flow: empurrão leve e desligável para o nível de desafio ideal (Fase 16, itens 18 e 21)
    FlowLevelingModule,
    // impacto do treino na capacidade e Energia do dia (Fase 19, item 29)
    TrainingModule,
    projectMongooseFeature,
  ],
  controllers: [
    AgentController,
    ProjectsCoreController,
    ProjectsPlanningController,
    ProjectsWbsController,
    ProjectsVisualizationController,
    WaveAndRiskController,
    CalendarController,
    DayPlanController,
    WeeklyReviewController,
    ProjectMaterialsController,
    ProjectSourcesController,
    ProjectChatController,
    AgentQuestionsController,
    ObserverController,
    PlanReviewController,
  ],
  providers: [
    // os casos de uso de IA do projeto (rascunhos, WBS, ondas) aplicam regras de projeto: moram aqui, não em ai/
    // (Fase 7, B-03). A IA (GeminiService, executor) vem do AIModule global.
    DraftsAiService,
    PromptBuilderService,
    RollingWaveAIService,
    WbsAiService,
    ProjectMaterialsService,
    MaterialTopicsService,
    LinkedContextService,
    ProjectChatService,
    AgentQuestionsService,
    ObserverService,
    ProjectResultsService,
    PlanReviewService,
    MethodResearchService,
    NormsChecklistService,
    CalibrationService,
    WbsDraftService,
    // agente orquestrador (Fase 8, fatia 6): etapas na ordem em que rodam
    { provide: AgentRunStore, useClass: MongooseAgentRunStore },
    SmartStep,
    AutonomousResearchStep,
    WbsThemeMapStep,
    WbsStep,
    WavesStep,
    PaceStep,
    RisksStep,
    CalibrationStep,
    {
      provide: AGENT_STEPS,
      inject: [
        SmartStep,
        AutonomousResearchStep,
        WbsThemeMapStep,
        WbsStep,
        WavesStep,
        PaceStep,
        RisksStep,
        CalibrationStep,
      ],
      useFactory: (...steps: AgentStep[]) => steps,
    },
    AgentRunService,
    AgentApproveService,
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
    WeekFitService,
    NightPlanService,
    NarrativeProgressService,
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
    ProjectMaterialsService,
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
    PaceService,
    PertDiagramService,
    DayPlanService,
    // a rastreabilidade encaixa as etapas de jornada na cadeia do agente
    AGENT_STEPS,
  ],
})
export class ProjectsModule {}
