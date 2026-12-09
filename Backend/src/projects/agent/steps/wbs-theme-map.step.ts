import { BadRequestException, Injectable } from '@nestjs/common';
import type { SmartObjectiveDto } from '../../dto/smart-objective.dto';
import { WbsDraftService } from '../../services/wbs/core/wbs-draft.service';
import type { AgentStep, AgentStepContext } from '../agent.types';
import { AUTONOMOUS_RESEARCH_STEP_ID, type AutonomousResearchOutput } from './autonomous-research.step';
import { SMART_STEP_ID } from './smart.step';

export const WBS_THEME_MAP_STEP_ID = 'wbsThemeMap';

/** Primeira etapa da WBS: extrai temas ponderados e marcos antes de ordenar pacotes e estimar horas. */
@Injectable()
export class WbsThemeMapStep implements AgentStep {
  readonly id = WBS_THEME_MAP_STEP_ID;

  constructor(private readonly drafts: WbsDraftService) {}

  async run(ctx: AgentStepContext) {
    const smart = ctx.draft[SMART_STEP_ID] as SmartObjectiveDto | undefined;
    if (!smart) {
      throw new BadRequestException('O mapa de temas depende do objetivo SMART.');
    }
    return this.drafts.generateThemeMap(
      ctx.projectId,
      {
        specific: smart.specific,
        measurable: smart.measurable,
        achievable: smart.achievable,
        relevant: smart.relevant,
        temporal: smart.temporal,
        summary: smart.summary,
        weeklyHours: smart.weeklyHours,
        useResearch: ctx.input.useResearch === true,
      },
      {
        smart,
        autonomousResearch: ctx.draft[AUTONOMOUS_RESEARCH_STEP_ID] as
          AutonomousResearchOutput | undefined,
      },
    );
  }
}
