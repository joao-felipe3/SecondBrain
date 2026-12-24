import { Module, Global } from '@nestjs/common';
import { GeminiService } from './services/core/gemini.service';
import { GeminiExecutorService } from './services/core/gemini-executor.service';
import { DeepResearchService } from './services/core/deep-research.service';
import { ChecklistAiService } from './services/tasks/checklist-ai.service';
import { SplitStepsAiService } from './services/tasks/split-steps-ai.service';
import { PertAiService } from './services/tasks/pert-ai.service';
import { SuggestionsAiService } from './services/tasks/suggestions-ai.service';
import { DependencyAiService } from './services/tasks/dependency-ai.service';
import { AiWikiService } from './services/wiki/ai-wiki.service';
import { AiWikiController } from './controllers/wiki/ai-wiki.controller';
import { AiBudgetModule } from './ai-budget.module';
import { AiTasksModule } from './ai-tasks.module';
import { AiProjectsModule } from './ai-projects.module';

@Global()
@Module({
  imports: [AiBudgetModule, AiTasksModule, AiProjectsModule],
  controllers: [AiWikiController],
  providers: [
    GeminiService,
    GeminiExecutorService,
    DeepResearchService,
    ChecklistAiService,
    SplitStepsAiService,
    PertAiService,
    SuggestionsAiService,
    DependencyAiService,
    AiWikiService,
  ],
  exports: [
    AiBudgetModule,
    AiTasksModule,
    AiProjectsModule,
    GeminiService,
    GeminiExecutorService,
    DeepResearchService,
    ChecklistAiService,
    SplitStepsAiService,
    PertAiService,
    SuggestionsAiService,
    DependencyAiService,
    AiWikiService,
  ],
})
export class AIModule {}
