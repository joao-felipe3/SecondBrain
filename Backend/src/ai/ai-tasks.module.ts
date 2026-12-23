import { Module } from '@nestjs/common';
import { ChecklistAiService } from './services/tasks/checklist-ai.service';
import { SplitStepsAiService } from './services/tasks/split-steps-ai.service';
import { LinkSuggestAiService } from './services/tasks/link-suggest-ai.service';
import { PertAiService } from './services/tasks/pert-ai.service';
import { SuggestionsAiService } from './services/tasks/suggestions-ai.service';
import { DependencyAiService } from './services/tasks/dependency-ai.service';
import { QuickAddAiService } from './services/tasks/quick-add-ai.service';
import { DayPlanExplainAiService } from './services/tasks/day-plan-explain-ai.service';
import { TaskEnrichAiService } from './services/tasks/task-enrich-ai.service';
import { TaskDraftAiService } from './services/tasks/task-draft-ai.service';
import { AiBudgetModule } from './ai-budget.module';
import { GeminiExecutorService } from './services/core/gemini-executor.service';

@Module({
  imports: [AiBudgetModule],
  providers: [
    GeminiExecutorService,
    ChecklistAiService,
    SplitStepsAiService,
    LinkSuggestAiService,
    PertAiService,
    SuggestionsAiService,
    DependencyAiService,
    QuickAddAiService,
    DayPlanExplainAiService,
    TaskEnrichAiService,
    TaskDraftAiService,
  ],
  exports: [
    ChecklistAiService,
    SplitStepsAiService,
    LinkSuggestAiService,
    PertAiService,
    SuggestionsAiService,
    DependencyAiService,
    QuickAddAiService,
    DayPlanExplainAiService,
    TaskEnrichAiService,
    TaskDraftAiService,
  ],
})
export class AiTasksModule {}
