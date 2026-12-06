import { Module } from '@nestjs/common';
import { AiWikiService } from './services/wiki/ai-wiki.service';
import { GeminiExecutorService } from './services/core/gemini-executor.service';

@Module({
  providers: [GeminiExecutorService, AiWikiService],
  exports: [AiWikiService],
})
export class AiProjectsModule {}
