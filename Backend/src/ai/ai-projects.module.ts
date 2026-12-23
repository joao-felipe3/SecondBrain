import { Module } from '@nestjs/common';
import { AiWikiService } from './services/wiki/ai-wiki.service';
import { AiBudgetModule } from './ai-budget.module';
import { GeminiExecutorService } from './services/core/gemini-executor.service';

@Module({
  imports: [AiBudgetModule],
  providers: [GeminiExecutorService, AiWikiService],
  exports: [AiWikiService],
})
export class AiProjectsModule {}
