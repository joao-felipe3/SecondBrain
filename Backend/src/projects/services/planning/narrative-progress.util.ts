export type NarrativeMode = 'journey' | 'training-arc';

export const JOURNEY_ACTS = [
  'Chamado',
  'Provações',
  'Transformação',
  'Resultado',
] as const;

export const TRAINING_ARC_ACTS = [
  'Base',
  'Intensificação',
  'Prova com Boss Gate',
] as const;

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
  acts: NarrativeAct[];
}

export function computeNarrativeLandmarks(params: {
  projectId: string;
  narrativeMode?: NarrativeMode;
  waves?: Array<{ status?: string; tasks?: Array<{ status?: string }> }>;
  tasks?: Array<{ status?: string }>;
}): NarrativeProgressView {
  const mode: NarrativeMode =
    params.narrativeMode === 'training-arc' ? 'training-arc' : 'journey';
  const titles = mode === 'training-arc' ? TRAINING_ARC_ACTS : JOURNEY_ACTS;
  const actCount = titles.length;

  const allTasks = params.tasks ?? [];
  const total = allTasks.length;
  const done = allTasks.filter((t) => t.status === 'done').length;
  const ratio = total > 0 ? done / total : 0;

  let currentActIndex = 0;
  if (total > 0) {
    if (done === total) {
      currentActIndex = actCount - 1;
    } else {
      currentActIndex = Math.min(actCount - 1, Math.floor(ratio * actCount));
    }
  } else if (params.waves && params.waves.length > 0) {
    const completedWaves = params.waves.filter((w) => w.status === 'completed').length;
    const waveRatio = completedWaves / params.waves.length;
    currentActIndex =
      completedWaves === params.waves.length
        ? actCount - 1
        : Math.min(actCount - 1, Math.floor(waveRatio * actCount));
  }

  const acts: NarrativeAct[] = titles.map((title, idx) => {
    const sliceStart = Math.floor((idx / actCount) * total);
    const sliceEnd = Math.floor(((idx + 1) / actCount) * total);
    const slice = allTasks.slice(sliceStart, sliceEnd);
    const sliceDone = slice.filter((t) => t.status === 'done').length;
    let status: NarrativeAct['status'] = 'upcoming';
    if (done === total && total > 0) {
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
    acts,
  };
}
