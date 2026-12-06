import { Injectable } from '@nestjs/common';
import { GenerateWaveSliceTasksDto } from '../../dto/wave.dto';
import { LeafTasksBufferService } from '../execution/leaf-tasks-buffer.service';
import { WaveDetailingService } from './wave-detailing.service';

/**
 * Prévia das micro-tarefas de uma fatia de onda, com o adiantamento das próximas fatias no buffer (o diálogo
 * interativo pede uma por vez). Saiu do `WaveAndRiskController` na Fase 7 (B-01), sem mudar o comportamento; o
 * controller só traduz o erro de limite da IA em HTTP 429.
 */
@Injectable()
export class WaveSliceTasksService {
  constructor(
    private readonly waveDetailing: WaveDetailingService,
    private readonly leafBuffer: LeafTasksBufferService,
  ) {}

  async preview(projectId: string, waveId: string, sliceId: string, dto: GenerateWaveSliceTasksDto) {
    const preferences = dto?.preferences || {};
    const keyFor = (id: string) =>
      `wavebuf:${projectId}:${waveId}:${id}:${preferences.modelOverride || ''}:${preferences.regenerateNonce || ''}`;

    for (const nextId of dto?.prefetchSliceIds || []) {
      if (nextId === sliceId) continue;
      this.leafBuffer.prefetch(keyFor(nextId), projectId, () =>
        this.waveDetailing.generateSliceTasks(projectId, waveId, nextId, preferences),
      );
    }

    const buffered = await this.leafBuffer.consume<{ tasks?: unknown[] }>(keyFor(sliceId));
    const result:
      Awaited<ReturnType<WaveDetailingService['generateSliceTasks']>> | { tasks?: unknown[] } =
      buffered ?? (await this.waveDetailing.generateSliceTasks(projectId, waveId, sliceId, preferences));
    return {
      ...result,
      message: `📝 ${result.tasks?.length || 0} micro-tarefas preparadas para revisão`,
    };
  }
}
