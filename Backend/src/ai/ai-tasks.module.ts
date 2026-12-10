import { Module } from '@nestjs/common';
import { ChecklistAiService } from './services/tasks/checklist-ai.service';
import { SplitStepsAiService } from './services/tasks/split-steps-ai.service';
import { PertAiService } from './services/tasks/pert-ai.service';
import { SuggestionsAiService } from './services/tasks/suggestions-ai.service';
import { DependencyAiService } from './services/tasks/dependency-ai.service';
import { QuickAddAiService } from './services/tasks/quick-add-ai.service';
import { DayPlanExplainAiService } from './services/tasks/day-plan-explain-ai.service';
import { GeminiExecutorService } from './services/core/gemini-executor.service';

@Module({
  providers: [
    GeminiExecutorService,
    ChecklistAiService,
    SplitStepsAiService,
    PertAiService,
    SuggestionsAiService,
    DependencyAiService,
    QuickAddAiService,
    DayPlanExplainAiService,
  ],
  exports: [
    ChecklistAiService,
    SplitStepsAiService,
    PertAiService,
    SuggestionsAiService,
    DependencyAiService,
    QuickAddAiService,
    DayPlanExplainAiService,
  ],
})
export class AiTasksModule {}
