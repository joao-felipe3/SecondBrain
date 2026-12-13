export type NarrativeMode = 'journey' | 'training-arc';

export const JOURNEY_ACTS = ['Chamado', 'Provações', 'Transformação', 'Resultado'] as const;

export const TRAINING_ARC_ACTS = ['Base', 'Intensificação', 'Prova com Boss Gate'] as const;

export interface NarrativeAct {
  index: number;
  title: string;
  status: 'completed' | 'current' | 'upcoming';
  completedTasks: number;
  totalTasks: number;
}

export interface NarrativeProgressView {
  projectId: string;
  narrativeMode: NarrativeMode;
  currentActIndex: number;
  completedWaves: number;
  totalWaves: number;
  completedMilestones: number;
  totalMilestones: number;
  bossGateUnlocked: boolean;
  acts: NarrativeAct[];
}

export function computeNarrativeLandmarks(params: {
  projectId: string;
  narrativeMode?: NarrativeMode;
  waves?: Array<{ status?: string; tasks?: Array<{ status?: string }> }>;
  tasks?: Array<{ status?: string; milestoneId?: string | null; difficult?: number }>;
  bossGateUnlocked?: boolean;
}): NarrativeProgressView {
  const mode: NarrativeMode = params.narrativeMode === 'training-arc' ? 'training-arc' : 'journey';
  const titles: readonly string[] = mode === 'training-arc' ? TRAINING_ARC_ACTS : JOURNEY_ACTS;
  const actCount = titles.length;

  const allTasks = params.tasks ?? [];
  const total = allTasks.length;
  const done = allTasks.filter((t) => t.status === 'done').length;

  const waves = params.waves ?? [];
  const totalWaves = waves.length;
  const completedWaves = waves.filter((w) => w.status === 'completed').length;

  const milestoneTasks = allTasks.filter((t) => Boolean(t.milestoneId));
  const totalMilestones = milestoneTasks.length;
  const completedMilestones = milestoneTasks.filter((t) => t.status === 'done').length;
  const bossGateUnlocked = params.bossGateUnlocked !== false;

  // Progresso combinado: tarefas + ondas + marcos (no Arco de Treino, tarefas difíceis pesam na Intensificação)
  const taskRatio = total > 0 ? done / total : 0;
  const waveRatio = totalWaves > 0 ? completedWaves / totalWaves : taskRatio;
  const milestoneRatio = totalMilestones > 0 ? completedMilestones / totalMilestones : taskRatio;
  const combinedRatio =
    mode === 'training-arc'
      ? taskRatio * 0.5 + waveRatio * 0.3 + milestoneRatio * 0.2
      : taskRatio * 0.45 + waveRatio * 0.35 + milestoneRatio * 0.2;

  const everythingDone =
    (total > 0 ? done === total : totalWaves > 0 && completedWaves === totalWaves) && bossGateUnlocked;

  let currentActIndex = 0;
  if (everythingDone) {
    currentActIndex = actCount - 1;
  } else if (total > 0 || totalWaves > 0) {
    currentActIndex = Math.min(actCount - 1, Math.floor(combinedRatio * actCount));
  }

  const acts: NarrativeAct[] = titles.map((title, idx) => {
    const sliceStart = Math.floor((idx / actCount) * total);
    const sliceEnd = Math.floor(((idx + 1) / actCount) * total);
    const slice = allTasks.slice(sliceStart, sliceEnd);
    const sliceDone = slice.filter((t) => t.status === 'done').length;
    let status: NarrativeAct['status'] = 'upcoming';
    if (everythingDone) {
      status = 'completed';
    } else if (idx < currentActIndex) {
      status = 'completed';
    } else if (idx === currentActIndex) {
      status = 'current';
    }
    return {
      index: idx,
      title,
      status,
      completedTasks: sliceDone,
      totalTasks: slice.length,
    };
  });

  return {
    projectId: params.projectId,
    narrativeMode: mode,
    currentActIndex,
    completedWaves,
    totalWaves,
    completedMilestones,
    totalMilestones,
    bossGateUnlocked,
    acts,
  };
}
