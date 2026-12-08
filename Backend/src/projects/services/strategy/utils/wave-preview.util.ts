import type { WBSNodeDto } from '../../../dto/wbs.dto';
import { getLeafNodesWithPaths } from '../../wbs/utils/wbs-helpers.util';
import {
  PlannedSlice,
  SlicingPackage,
  describeWaveFromSlices,
  roundToHalf,
  scheduleWaves,
  sliceWbsPackagesIntoWaves,
} from './wave-slicing.util';

/** Horas abaixo disso não viram fatia (mesma sobra de arredondamento do planejamento real). */
const MIN_REMAINING_HOURS = 0.5;

export interface WavePreviewWave {
  waveNumber: number;
  startDate: string;
  endDate: string;
  hours: number;
  description: string;
  packages: string[];
  /** horas de cada pacote nesta onda, pelo caminho "Entrega > Pacote" (o rascunho ainda não tem ids) */
  slices: Array<{ wbsNodeId: string; hours: number }>;
}

export interface WavePreview {
  waves: WavePreviewWave[];
  totalHours: number;
  /** Prazo que a capacidade diária exige, quando o pedido não comporta as horas; senão null */
  adjustedDeadline: string | null;
}

/**
 * Prévia das ondas de uma WBS que ainda não foi salva: o mesmo fatiamento e o mesmo calendário do planejamento real
 * (`RollingWavePlanningService.createInitialWaves`), mas sem ler nem gravar nada e sem a IA que reescreve os objetivos
 * das fatias. Sem tarefas criadas, sessões nem ondas anteriores, o que falta de cada pacote é a estimativa inteira.
 */
export function previewWaves(
  tree: WBSNodeDto[],
  options: {
    startDate: Date;
    deadline?: Date | string | null;
    dailyCapacityHours: number;
    waveTargetHours: number;
  },
): WavePreview {
  const packages: SlicingPackage[] = getLeafNodesWithPaths(tree)
    .map(({ node, path }) => ({
      wbsNodeId: path,
      wbsPath: path,
      packageName: node.name,
      description: node.description,
      branchKey: path.split(' > ')[0] || path,
      remainingHours: roundToHalf(Number(node.estimatedHours) || 0),
    }))
    .filter((pkg) => pkg.remainingHours >= MIN_REMAINING_HOURS);

  const totalHours = roundToHalf(packages.reduce((sum, p) => sum + p.remainingHours, 0));
  if (packages.length === 0) return { waves: [], totalHours: 0, adjustedDeadline: null };

  const slicesByWave: PlannedSlice[][] = sliceWbsPackagesIntoWaves(packages, options.waveTargetHours);
  const schedule = scheduleWaves({
    waveHours: slicesByWave.map((slices) => slices.reduce((sum, s) => sum + s.hours, 0)),
    startDate: options.startDate,
    deadline: options.deadline,
    dailyCapacityHours: options.dailyCapacityHours,
  });

  return {
    totalHours,
    adjustedDeadline: schedule.adjustedDeadline ? schedule.adjustedDeadline.toISOString() : null,
    waves: schedule.waves.map((slot, i) => ({
      waveNumber: i + 1,
      startDate: slot.startDate.toISOString(),
      endDate: slot.endDate.toISOString(),
      hours: roundToHalf(slot.hours),
      description: describeWaveFromSlices(slicesByWave[i]),
      packages: Array.from(new Set(slicesByWave[i].map((s) => s.packageName))),
      slices: slicesByWave[i].map((s) => ({ wbsNodeId: s.wbsNodeId, hours: s.hours })),
    })),
  };
}
