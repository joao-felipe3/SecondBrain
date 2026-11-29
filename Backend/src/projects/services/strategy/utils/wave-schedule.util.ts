/**
 * "Cronograma de Ondas": o projeto inteiro no tempo, onda a onda, com os marcos que importam (hoje,
 * prazo, data pedida no SMART e término previsto no ritmo planejado e no real) e a onda atual aberta
 * em fatias. Substitui o Gantt por tarefa: micro-tarefas não têm datas próprias e só existem para o
 * horizonte (2 ondas), então um Gantt de tarefas nunca mostrava o projeto. Funções puras, sem banco.
 */

export interface ScheduleWaveInput {
  waveNumber: number;
  startDate: Date;
  endDate: Date;
  status: 'planned' | 'active' | 'completed';
  taskIds: string[];
  slices: Array<{
    packageName: string;
    goal: string;
    hours: number;
    sliceIndex: number;
    sliceCount: number;
    status: 'planned' | 'detailed';
    taskIds: string[];
  }>;
}

export interface ScheduleTaskInput {
  id: string;
  hours: number;
  isConcluded: boolean;
}

export type ScheduleWaveState = 'completed' | 'current' | 'future';

export interface ScheduleWave {
  waveNumber: number;
  startDate: string;
  endDate: string;
  state: ScheduleWaveState;
  hours: number;
  doneHours: number;
  taskCount: number;
  doneCount: number;
  /** a onda já foi detalhada em micro-tarefas (ao menos uma fatia) */
  detailed: boolean;
  /** pacotes trabalhados na onda (nomes únicos) */
  packages: string[];
}

export type ScheduleMarkerKind = 'today' | 'deadline' | 'milestone' | 'finish_planned' | 'finish_actual';

export interface ScheduleMarker {
  kind: ScheduleMarkerKind;
  date: string;
  label: string;
}

export interface ScheduleSlice {
  packageName: string;
  goal: string;
  hours: number;
  part: string;
  detailed: boolean;
  taskCount: number;
  doneCount: number;
}

export interface WaveSchedule {
  range: { start: string; end: string } | null;
  waves: ScheduleWave[];
  markers: ScheduleMarker[];
  current: (ScheduleWave & { slices: ScheduleSlice[] }) | null;
}

const MARKER_LABEL: Record<ScheduleMarkerKind, string> = {
  today: 'Hoje',
  deadline: 'Prazo',
  milestone: 'Data pedida',
  finish_planned: 'Término no ritmo planejado',
  finish_actual: 'Término no ritmo real',
};

const round1 = (v: number) => Math.round(v * 10) / 10;
const valid = (d: Date | null | undefined): d is Date => !!d && !Number.isNaN(d.getTime());

export function buildWaveSchedule(input: {
  now: Date;
  waves: ScheduleWaveInput[];
  tasks: ScheduleTaskInput[];
  deadline: Date | null;
  milestone: Date | null;
  finishPlanned: Date | null;
  finishActual: Date | null;
}): WaveSchedule {
  const { now } = input;
  const taskById = new Map(input.tasks.map((t) => [t.id, t]));
  const sorted = [...input.waves].sort((a, b) => a.waveNumber - b.waveNumber);
  const currentWave =
    sorted.find((w) => w.status === 'active') ?? sorted.find((w) => w.status !== 'completed');

  const stats = (ids: string[]) => {
    const tasks = [...new Set(ids)]
      .map((id) => taskById.get(id))
      .filter((t): t is ScheduleTaskInput => !!t);
    const done = tasks.filter((t) => t.isConcluded);
    return {
      taskCount: tasks.length,
      doneCount: done.length,
      taskHours: tasks.reduce((s, t) => s + t.hours, 0),
      doneHours: done.reduce((s, t) => s + t.hours, 0),
    };
  };

  const waves: ScheduleWave[] = sorted.map((w) => {
    const ids = [...w.taskIds, ...w.slices.flatMap((s) => s.taskIds)];
    const st = stats(ids);
    const sliceHours = w.slices.reduce((s, sl) => s + (Number(sl.hours) || 0), 0);
    const state: ScheduleWaveState =
      w.status === 'completed' ? 'completed' : w === currentWave ? 'current' : 'future';
    return {
      waveNumber: w.waveNumber,
      startDate: w.startDate.toISOString(),
      endDate: w.endDate.toISOString(),
      state,
      // horas planejadas: as fatias; ondas antigas sem fatias usam as horas das tarefas
      hours: round1(sliceHours > 0 ? sliceHours : st.taskHours),
      doneHours: round1(st.doneHours),
      taskCount: st.taskCount,
      doneCount: st.doneCount,
      detailed:
        w.slices.some((s) => s.status === 'detailed') || (w.slices.length === 0 && st.taskCount > 0),
      packages: [...new Set(w.slices.map((s) => s.packageName).filter(Boolean))],
    };
  });

  const markers: ScheduleMarker[] = [];
  const pushMarker = (kind: ScheduleMarkerKind, date: Date | null) => {
    if (valid(date)) markers.push({ kind, date: date.toISOString(), label: MARKER_LABEL[kind] });
  };
  pushMarker('today', now);
  pushMarker('deadline', input.deadline);
  // a data pedida só é marco quando difere do prazo (o SMART ajustou o prazo à realidade)
  if (
    valid(input.milestone) &&
    (!valid(input.deadline) || input.milestone.getTime() !== input.deadline.getTime())
  ) {
    pushMarker('milestone', input.milestone);
  }
  pushMarker('finish_planned', input.finishPlanned);
  pushMarker('finish_actual', input.finishActual);

  const dates = [
    ...sorted.flatMap((w) => [w.startDate, w.endDate]),
    ...markers.map((m) => new Date(m.date)),
  ].filter(valid);
  const range =
    sorted.length > 0 && dates.length > 0
      ? {
          start: new Date(Math.min(...dates.map((d) => d.getTime()))).toISOString(),
          end: new Date(Math.max(...dates.map((d) => d.getTime()))).toISOString(),
        }
      : null;

  const currentScheduled = waves.find((w) => w.state === 'current');
  const current =
    currentWave && currentScheduled
      ? {
          ...currentScheduled,
          slices: currentWave.slices.map((s) => {
            const st = stats(s.taskIds);
            return {
              packageName: s.packageName,
              goal: s.goal,
              hours: round1(Number(s.hours) || 0),
              part: s.sliceCount > 1 ? `${s.sliceIndex}/${s.sliceCount}` : '',
              detailed: s.status === 'detailed',
              taskCount: st.taskCount,
              doneCount: st.doneCount,
            };
          }),
        }
      : null;

  return { range, waves, markers, current };
}
