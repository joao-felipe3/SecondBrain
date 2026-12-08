import { BadRequestException, Injectable } from '@nestjs/common';
import { envNumber, envString } from '../../../config/env';
import type { SmartObjectiveDto } from '../../dto/smart-objective.dto';
import { WavePreview, previewWaves } from '../../services/strategy/utils/wave-preview.util';
import { resolveWaveTargetHours } from '../../services/strategy/utils/wave-slicing.util';
import type { AgentStep, AgentStepContext } from '../agent.types';
import { SMART_STEP_ID } from './smart.step';
import { WBS_STEP_ID, WbsStepOutput } from './wbs.step';

export const WAVES_STEP_ID = 'waves';

const formatDate = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

/**
 * Etapa 4: a prévia das ondas, sem gravar nada e sem IA. Mostra quantas ondas saem, com que datas e horas, e confere se
 * o calendário cabe no prazo. Não adianta repetir: a conta é a mesma, então a reprovação vai direto ao usuário.
 */
@Injectable()
export class WavesStep implements AgentStep {
  readonly id = WAVES_STEP_ID;
  readonly retryable = false;

  // eslint-disable-next-line @typescript-eslint/require-await -- a etapa é síncrona; `async` converte o erro em rejeição
  async run(ctx: AgentStepContext): Promise<WavePreview> {
    const wbs = ctx.draft[WBS_STEP_ID] as WbsStepOutput | undefined;
    const smart = ctx.draft[SMART_STEP_ID] as SmartObjectiveDto | undefined;
    if (!wbs?.nodes?.length)
      throw new BadRequestException('As ondas dependem da WBS, que ainda não foi gerada.');
    return previewWaves(wbs.nodes, {
      startDate: new Date(),
      deadline: smart?.deadline ?? null,
      dailyCapacityHours: envNumber('ROLLING_WAVE_DAILY_CAPACITY_HOURS') || 6,
      waveTargetHours: resolveWaveTargetHours(envString('ROLLING_WAVE_TARGET_HOURS')),
    });
  }

  verify(output: unknown): string[] {
    const preview = output as WavePreview;
    if (preview.waves.length === 0) return ['Não há horas a planejar: a WBS não tem pacotes com horas.'];
    if (preview.adjustedDeadline) {
      return [
        `As ${preview.totalHours}h da WBS não cabem até o prazo na capacidade diária das ondas; o calendário só fecha em ${formatDate(preview.adjustedDeadline)}. Adie o prazo ou reduza o escopo.`,
      ];
    }
    return [];
  }
}
