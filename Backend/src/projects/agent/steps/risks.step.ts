import { BadRequestException, Injectable } from '@nestjs/common';
import type { SmartObjectiveDto } from '../../dto/smart-objective.dto';
import { ProjectsService } from '../../projects.service';
import { RiskService } from '../../services/execution/risk.service';
import {
  RiskProjectContext,
  riskContextBlock,
  riskSeverity,
} from '../../services/execution/utils/risk-context.util';
import { MethodResearchService } from '../../services/review/method-research.service';
import { getLeafNodesWithPaths } from '../../services/wbs/utils/wbs-helpers.util';
import type { WavePreview } from '../../services/strategy/utils/wave-preview.util';
import type { AgentStep, AgentStepContext } from '../agent.types';
import { SMART_STEP_ID } from './smart.step';
import { WBS_STEP_ID, WbsStepOutput } from './wbs.step';
import { WAVES_STEP_ID } from './waves.step';

export const RISKS_STEP_ID = 'risks';

export interface ProposedRiskView {
  description: string;
  probability: number;
  impact: number;
  severity: 'baixa' | 'média' | 'alta';
  mitigationPlan?: string;
  trigger?: string;
  signal?: unknown;
  suggestedResponse?: string;
}

export interface RisksStepOutput {
  risks: ProposedRiskView[];
}

/**
 * Etapa 7: riscos do plano do rascunho. Uma chamada de IA que descreve o projeto pelo SMART, a WBS e as ondas do
 * rascunho (não pelo que está salvo) e propõe os riscos, sem gravar. Só informa: os riscos de gravidade alta viram notas, e
 * o usuário escolhe quais entram no projeto ao aprovar.
 */
@Injectable()
export class RisksStep implements AgentStep {
  readonly id = RISKS_STEP_ID;
  readonly advisory = true;

  constructor(
    private readonly projects: ProjectsService,
    private readonly risks: RiskService,
    private readonly research: MethodResearchService,
  ) {}

  async run(ctx: AgentStepContext): Promise<RisksStepOutput> {
    const wbs = ctx.draft[WBS_STEP_ID] as WbsStepOutput | undefined;
    const smart = ctx.draft[SMART_STEP_ID] as SmartObjectiveDto | undefined;
    const waves = ctx.draft[WAVES_STEP_ID] as WavePreview | undefined;
    if (!wbs?.nodes?.length || !smart) {
      throw new BadRequestException('Os riscos dependem do SMART e da WBS do rascunho.');
    }
    const project = await this.projects.findOne(ctx.projectId);

    const packages = getLeafNodesWithPaths(wbs.nodes).map(({ node }) => ({
      name: node.name,
      hours: Number(node.estimatedHours) || 0,
    }));
    const context: RiskProjectContext = {
      name: project?.name ?? 'Projeto',
      description: project?.description,
      smart: {
        summary: smart.summary,
        deadline: smart.deadline ?? null,
        weeklyHours: smart.weeklyHours,
        effortHours: wbs.budgetValidation?.totalLeafHours,
      },
      waves: { total: waves?.waves.length ?? 0, current: null },
      packages,
    };

    // só o texto de pesquisa já guardado no servidor, e só se o usuário pediu para usar
    const premortem =
      ctx.input.useResearch === true ? await this.research.contextFor(ctx.projectId, 'premortem') : null;
    const proposed = await this.risks.proposeRisks(riskContextBlock(context), premortem?.text);

    return {
      risks: proposed.map((risk) => {
        const probability = Number(risk.probability) || 30;
        const impact = Number(risk.impact) || 3;
        return {
          description: risk.description.trim(),
          probability,
          impact,
          severity: riskSeverity(probability, impact),
          mitigationPlan: risk.mitigationPlan,
          trigger: risk.trigger,
          signal: risk.signal,
          suggestedResponse: risk.suggestedResponse,
        };
      }),
    };
  }

  verify(output: unknown): string[] {
    const { risks } = output as RisksStepOutput;
    return risks.filter((r) => r.severity === 'alta').map((r) => `Risco alto: ${r.description}`);
  }
}
