export type NarrativeMode = 'journey' | 'training-arc';

export const JOURNEY_ACTS = ['Chamado', 'Provações', 'Transformação', 'Resultado'] as const;

export const TRAINING_ARC_ACTS = ['Base', 'Intensificação', 'Prova com Boss Gate'] as const;

export interface NarrativeAct {
  index: number;
  title: string;
  subtitle?: string;
  status: 'completed' | 'current' | 'upcoming';
  completedTasks: number;
  totalTasks: number;
  drillTarget?: {
    focusSessions: number;
    drills: number;
    skillCheck?: string;
  };
}

export interface BossGateCriteriaSummary {
  sessions: { current: number; required: number };
  drills: { current: number; required: number };
  durability: { current: number; required: number };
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
  bossGateReasons: string[];
  bossGateCriteria?: BossGateCriteriaSummary;
  acts: NarrativeAct[];
}

const TRAINING_ARC_PROTOCOLS: ReadonlyArray<{
  subtitle: string;
  drillTarget: { focusSessions: number; drills: number; skillCheck: string };
}> = [
  {
    subtitle: 'Rotina + drills leves',
    drillTarget: { focusSessions: 1, drills: 1, skillCheck: 'Consistência inicial' },
  },
  {
    subtitle: 'Sprints curtos + skill checks',
    drillTarget: { focusSessions: 2, drills: 2, skillCheck: 'Bloco focado sem pausa' },
  },
  {
    subtitle: 'Desafio final + Boss Gate',
    drillTarget: { focusSessions: 2, drills: 2, skillCheck: 'Prova real (meta do Boss Gate)' },
  },
];

const JOURNEY_PROTOCOLS: ReadonlyArray<{ subtitle: string }> = [
  { subtitle: 'Abertura da jornada' },
  { subtitle: 'Obstáculos e ondas' },
  { subtitle: 'Virada de domínio' },
  { subtitle: 'Consolidação e desfecho' },
];

export function computeNarrativeLandmarks(params: {
  projectId: string;
  narrativeMode?: NarrativeMode;
  waves?: Array<{ status?: string; tasks?: Array<{ status?: string }> }>;
  tasks?: Array<{ status?: string; milestoneId?: string | null; difficult?: number }>;
  bossGateUnlocked?: boolean;
  gateEvidence?: {
    openMilestoneTasks?: number;
    focusSessionsDone?: number;
    drillsDone?: number;
    durabilityEnabled?: boolean;
    durabilityValue?: number;
  };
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

  const bossGateReasons: string[] = [];
  let bossGateCriteria: BossGateCriteriaSummary | undefined;
  let bossGateUnlocked = params.bossGateUnlocked !== false;

  if (params.gateEvidence) {
    const ev = params.gateEvidence;
    const openMilestones = ev.openMilestoneTasks ?? Math.max(0, totalMilestones - completedMilestones);
    const reqSessions = mode === 'training-arc' ? 2 : totalMilestones > 0 ? 1 : 0;
    const reqDrills = mode === 'training-arc' ? 2 : 0;
    const reqDurability = ev.durabilityEnabled ? 40 : 0;
    const sessions = ev.focusSessionsDone ?? 0;
    const drills = ev.drillsDone ?? 0;
    const durability = ev.durabilityValue ?? 100;

    if (openMilestones > 0) {
      bossGateReasons.push(`Concluir ${openMilestones} tarefa(s)-marco aberta(s)`);
    }
    if (reqSessions > 0 && sessions < reqSessions) {
      bossGateReasons.push(`Sessões de foco no projeto (${sessions}/${reqSessions})`);
    }
    if (reqDrills > 0 && drills < reqDrills) {
      bossGateReasons.push(`Drills/sprints de treino (${drills}/${reqDrills})`);
    }
    if (reqDurability > 0 && durability < reqDurability) {
      bossGateReasons.push(`Durabilidade mínima ${reqDurability}% (${durability}%)`);
    }

    bossGateCriteria = {
      sessions: { current: sessions, required: reqSessions },
      drills: { current: drills, required: reqDrills },
      durability: { current: durability, required: reqDurability },
    };
    bossGateUnlocked = bossGateReasons.length === 0;
  }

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
    const trainingProto = mode === 'training-arc' ? TRAINING_ARC_PROTOCOLS[idx] : undefined;
    const journeyProto = mode === 'journey' ? JOURNEY_PROTOCOLS[idx] : undefined;
    return {
      index: idx,
      title,
      subtitle: trainingProto?.subtitle ?? journeyProto?.subtitle,
      status,
      completedTasks: sliceDone,
      totalTasks: slice.length,
      ...(trainingProto ? { drillTarget: trainingProto.drillTarget } : {}),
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
    bossGateReasons,
    ...(bossGateCriteria ? { bossGateCriteria } : {}),
    acts,
  };
}
