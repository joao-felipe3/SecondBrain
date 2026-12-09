import { BadRequestException, Injectable } from '@nestjs/common';
import type { SmartObjectiveDto } from '../../dto/smart-objective.dto';
import type { BudgetValidationSummary } from '../../interfaces';
import type { WBSNodeDto } from '../../dto/wbs.dto';
import { WbsDraftService } from '../../services/wbs/core/wbs-draft.service';
import type { AgentStep, AgentStepContext } from '../agent.types';
import { SMART_STEP_ID } from './smart.step';
import { AUTONOMOUS_RESEARCH_STEP_ID, AutonomousResearchOutput } from './autonomous-research.step';
import { WBS_THEME_MAP_STEP_ID } from './wbs-theme-map.step';
import type { WbsThemeMap } from '../../interfaces';

export const WBS_STEP_ID = 'wbs';

export interface WbsStepOutput {
  nodes: WBSNodeDto[];
  validation: { valid: boolean; violations: { valid: boolean; reason?: string }[] };
  budgetValidation: BudgetValidationSummary;
  materialsUsed: unknown;
  researchUsed: unknown;
  themeMap: WbsThemeMap;
}

/**
 * Etapa 3: a WBS (rascunho, nada é gravado). Parte do SMART do rascunho, não do salvo no projeto. O verificador confere a
 * regra 8/80 e a cobertura do orçamento, e o que reprova volta ao modelo como correção.
 */
@Injectable()
export class WbsStep implements AgentStep {
  readonly id = WBS_STEP_ID;

  constructor(private readonly drafts: WbsDraftService) {}

  async run(ctx: AgentStepContext): Promise<WbsStepOutput> {
    const smart = ctx.draft[SMART_STEP_ID] as SmartObjectiveDto | undefined;
    if (!smart)
      throw new BadRequestException('A WBS depende do objetivo SMART, que ainda não foi gerado.');
    return await this.drafts.generate(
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
        feedback: ctx.feedback,
      },
      {
        smart,
        autonomousResearch: ctx.draft[AUTONOMOUS_RESEARCH_STEP_ID] as
          AutonomousResearchOutput | undefined,
        themeMap: ctx.draft[WBS_THEME_MAP_STEP_ID] as WbsThemeMap | undefined,
      },
    );
  }

  verify(output: unknown): string[] {
    const { validation, budgetValidation } = output as WbsStepOutput;
    const problems: string[] = [];
    for (const violation of validation.violations) {
      if (violation.reason) problems.push(violation.reason);
    }
    if (budgetValidation.overBudget) {
      problems.push(
        `A soma dos pacotes (${budgetValidation.totalLeafHours}h) passa do orçamento de ${budgetValidation.budgetHours}h em ${Math.abs(budgetValidation.deltaHours)}h: reduza as horas ou o número de pacotes.`,
      );
    } else if (budgetValidation.underBudget) {
      problems.push(
        `A soma dos pacotes (${budgetValidation.totalLeafHours}h) cobre menos de 90% do orçamento de ${budgetValidation.budgetHours}h: acrescente pacotes ou horas para cobrir o esforço da meta.`,
      );
    }
    return problems;
  }
}
