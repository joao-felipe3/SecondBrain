import { Injectable, Logger } from '@nestjs/common';
import { WbsAiService } from './wbs-ai.service';
import { WBSNodeDto } from '../../../dto/wbs.dto';
import { GenerateWbsInput, WbsThemeMapAiOutput } from '../../../interfaces';
import type { WbsThemeMapPromptInput } from '../../../../ai/prompts/projects/wbs.prompts';
import { AiUnavailableError } from '../../../../shared/errors';

interface RawWBSNode {
  name?: string;
  description?: string;
  estimatedHours?: number;
  order?: number;
  sources?: string[];
  children?: RawWBSNode[];
}

// Handles WBS generation from SMART objectives using Gemini AI
@Injectable()
export class WbsGenerationService {
  private readonly logger = new Logger(WbsGenerationService.name);

  constructor(private readonly wbsAiService: WbsAiService) {}

  async generateThemeMap(input: WbsThemeMapPromptInput): Promise<WbsThemeMapAiOutput> {
    return this.wbsAiService.generateThemeMap(input);
  }

  // Generate a WBS from a SMART objective using Gemini
  async generate(smartObjective: GenerateWbsInput): Promise<WBSNodeDto[]> {
    try {
      const parsed = (await this.wbsAiService.generateWbs(smartObjective)) as RawWBSNode[];
      return this.normalizeNodes(parsed, 1);
    } catch (error) {
      this.logger.error('Erro ao gerar WBS', error instanceof Error ? error.stack : String(error));
      throw new AiUnavailableError('Não foi possível gerar a WBS com IA');
    }
  }

  private normalizeNodes(nodes: RawWBSNode[], level: number): WBSNodeDto[] {
    return nodes.map((node, index) => ({
      name: String(node.name || 'Sem nome'),
      description: String(node.description || ''),
      level: level,
      estimatedHours: Number(node.estimatedHours) || 0,
      order: node.order || index + 1,
      sources: Array.isArray(node.sources)
        ? node.sources.filter((source): source is string => typeof source === 'string')
        : [],
      children:
        node.children && Array.isArray(node.children)
          ? this.normalizeNodes(node.children, level + 1)
          : [],
    }));
  }
}
