import { BadRequestException, Injectable } from '@nestjs/common';
import type { SmartObjectiveDto } from '../../dto/smart-objective.dto';
import { CalibrationService } from '../../services/review/calibration.service';
import type { AgentStep, AgentStepContext } from '../agent.types';
import { SMART_STEP_ID } from './smart.step';
import { WBS_STEP_ID, WbsStepOutput } from './wbs.step';

export const CALIBRATION_STEP_ID = 'calibration';

type Calibration = Awaited<ReturnType<CalibrationService['calibrate']>>;

const VERDICT_TEXT: Record<Calibration['verdict'], string> = {
  below: 'o plano soma menos que o tempo otimista de quem fez: parece otimista demais',
  tight: 'o plano está apertado: entre o tempo otimista e o esperado',
  comfortable: 'o plano tem folga: entre o tempo esperado e o pessimista',
  above: 'o plano soma mais que o tempo pessimista: pode estar inflado',
};

/**
 * Etapa 8: calibração PERT por dados reais. Só roda se o usuário pediu (`input.calibrate`), porque a pesquisa na web usa
 * o modelo forte. Compara as horas da WBS do rascunho com a faixa que executores reais levam e só informa: não muda a WBS.
 */
@Injectable()
export class CalibrationStep implements AgentStep {
  readonly id = CALIBRATION_STEP_ID;
  readonly advisory = true;

  constructor(private readonly calibration: CalibrationService) {}

  enabled(ctx: AgentStepContext): boolean {
    return ctx.input.calibrate === true;
  }

  async run(ctx: AgentStepContext): Promise<Calibration> {
    const wbs = ctx.draft[WBS_STEP_ID] as WbsStepOutput | undefined;
    const smart = ctx.draft[SMART_STEP_ID] as SmartObjectiveDto | undefined;
    const plannedHours = Number(wbs?.budgetValidation?.totalLeafHours);
    if (!(plannedHours > 0))
      throw new BadRequestException('A calibração depende das horas da WBS do rascunho.');
    return await this.calibration.calibrate(ctx.projectId, { plannedHours, objective: smart?.summary });
  }

  verify(output: unknown): string[] {
    const c = output as Calibration;
    const { optimisticHours: o, pessimisticHours: p } = c.estimate;
    return [
      `Executores reais levam de ${o}h a ${p}h (esperado ${c.expectedHours}h); com ${c.plannedHours}h, ${VERDICT_TEXT[c.verdict]}.`,
    ];
  }
}
