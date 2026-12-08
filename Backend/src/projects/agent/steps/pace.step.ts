import { BadRequestException, Injectable } from '@nestjs/common';
import type { SmartObjectiveDto } from '../../dto/smart-objective.dto';
import { assessFeasibility } from '../../services/strategy/utils/smart-feasibility.util';
import type { AgentStep, AgentStepContext } from '../agent.types';
import { SMART_STEP_ID } from './smart.step';
import { WBS_STEP_ID, WbsStepOutput } from './wbs.step';

export const PACE_STEP_ID = 'pace';

export interface PaceStepOutput {
  totalHours: number;
  weeklyHours: number;
  /** Semanas que as horas pedem no ritmo informado */
  requiredWeeks: number;
  /** Semanas até o prazo (0 sem prazo) */
  weeksAvailable: number;
  /** Horas que cabem até o prazo */
  capacityHours: number;
  feasible: boolean;
  /** Horas por semana para cumprir o prazo pedido */
  requiredWeeklyHours: number;
  realisticDeadline: string;
  deadline: string | null;
}

/**
 * Etapa 5: ritmo e prazo. Confere se as horas da WBS cabem no prazo com as horas por semana do usuário (as mesmas contas
 * da viabilidade do SMART, sem IA). Sem repetição: o que falta é decisão do usuário (mais horas por semana ou mais prazo).
 */
@Injectable()
export class PaceStep implements AgentStep {
  readonly id = PACE_STEP_ID;
  readonly retryable = false;

  // eslint-disable-next-line @typescript-eslint/require-await -- a etapa é síncrona; `async` converte o erro em rejeição
  async run(ctx: AgentStepContext): Promise<PaceStepOutput> {
    const wbs = ctx.draft[WBS_STEP_ID] as WbsStepOutput | undefined;
    const smart = ctx.draft[SMART_STEP_ID] as SmartObjectiveDto | undefined;
    const totalHours = Number(wbs?.budgetValidation?.totalLeafHours);
    const weeklyHours = Number(smart?.weeklyHours);
    if (!(totalHours > 0) || !(weeklyHours > 0)) {
      throw new BadRequestException(
        'Ritmo e prazo dependem das horas da WBS e das horas por semana do SMART.',
      );
    }
    const deadline = smart?.deadline ? new Date(smart.deadline) : null;
    const result = assessFeasibility({
      effort: {
        minHours: totalHours,
        likelyHours: totalHours,
        maxHours: totalHours,
        basis: 'WBS do rascunho',
      },
      weeklyHours,
      requestedDeadline: deadline && !Number.isNaN(deadline.getTime()) ? deadline : null,
    });
    return {
      totalHours,
      weeklyHours,
      requiredWeeks: result.requiredWeeks,
      weeksAvailable: result.weeksAvailable,
      capacityHours: result.capacityHours,
      feasible: result.feasible,
      requiredWeeklyHours: result.requiredWeeklyHours,
      realisticDeadline: result.realisticDeadline.toISOString(),
      deadline: deadline ? deadline.toISOString() : null,
    };
  }

  verify(output: unknown): string[] {
    const pace = output as PaceStepOutput;
    if (pace.feasible) return [];
    return [
      `Com ${pace.weeklyHours}h por semana, as ${pace.totalHours}h da WBS levam ${pace.requiredWeeks} semanas, mas até o prazo cabem só ${pace.capacityHours}h. Para cumprir o prazo seriam ${pace.requiredWeeklyHours}h por semana; ou o prazo vai para ${new Date(pace.realisticDeadline).toLocaleDateString('pt-BR')}.`,
    ];
  }
}
