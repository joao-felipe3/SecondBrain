// Retrospectiva da semana (sem banco): o que foi feito, quanto foi de foco, em quais dias e em quais projetos. Funções
// puras; o "hoje" e o fuso vêm do cliente (`date`, `tzOffsetMinutes`), como no plano do dia.
import { addDays, deadlineDayKey } from './day-plan.util';

export const RETRO_DAYS = 7;

export interface RetroTask {
  id: string;
  name: string;
  projectId?: string;
  /** Quando foi concluída. */
  completedAt: Date | string;
}

export interface RetroSession {
  taskId?: string | null;
  kind: 'focus' | 'short-break' | 'long-break' | 'sprint' | 'tracked';
  actualSeconds: number;
  completed: boolean;
  startedAt: Date | string;
  switchReason?: string | null;
}

export interface RetroProjectInfo {
  name: string;
  color?: string;
}

export interface RetroInput {
  tasks: RetroTask[];
  sessions: RetroSession[];
  /** Projeto de cada tarefa citada nas sessões (as tarefas feitas já trazem o próprio). */
  taskProject: Map<string, string | undefined>;
  projects: Map<string, RetroProjectInfo>;
  /** Último dia da semana (o dia local do cliente). */
  today: string;
  tzOffsetMinutes: number;
}

export interface RetroDay {
  day: string;
  focusMinutes: number;
  tasksDone: number;
}

export interface RetroProject {
  projectId: string | null;
  name: string;
  color?: string;
  focusMinutes: number;
  tasksDone: number;
}

export interface Retrospective {
  from: string;
  to: string;
  days: RetroDay[];
  completedCount: number;
  completed: Array<{ id: string; name: string; projectId: string | null; day: string }>;
  /** Minutos de foco, de sprint e de trabalho confirmado sem cronômetro. */
  focusMinutes: number;
  /** Pomodoros de foco que chegaram ao fim. */
  pomodoros: number;
  /** Focos interrompidos ou pulados. */
  interrupted: number;
  /** Dias da semana com algum foco. */
  activeDays: number;
  bestDay: { day: string; focusMinutes: number } | null;
  byProject: RetroProject[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Os 7 dias da semana, do mais antigo ao de hoje. */
export function weekDays(today: string, count: number = RETRO_DAYS): string[] {
  return Array.from({ length: count }, (_, i) => addDays(today, i - (count - 1)));
}

export function buildRetrospective(input: RetroInput): Retrospective {
  const days = weekDays(input.today);
  const inWeek = new Set(days);
  const byDay = new Map<string, RetroDay>(
    days.map((day) => [day, { day, focusMinutes: 0, tasksDone: 0 }]),
  );
  const byProject = new Map<string, RetroProject>();
  const bucket = (projectId: string | undefined): RetroProject => {
    const key = projectId ?? '';
    let row = byProject.get(key);
    if (!row) {
      const info = projectId ? input.projects.get(projectId) : undefined;
      row = {
        projectId: projectId ?? null,
        name: info?.name ?? 'Sem projeto',
        color: info?.color,
        focusMinutes: 0,
        tasksDone: 0,
      };
      byProject.set(key, row);
    }
    return row;
  };

  const completed: Retrospective['completed'] = [];
  for (const task of input.tasks) {
    const day = deadlineDayKey(task.completedAt, input.tzOffsetMinutes);
    if (!day || !inWeek.has(day)) continue;
    byDay.get(day)!.tasksDone += 1;
    bucket(task.projectId).tasksDone += 1;
    completed.push({ id: task.id, name: task.name, projectId: task.projectId ?? null, day });
  }
  completed.sort((a, b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name, 'pt-BR'));

  let focusMinutes = 0;
  let pomodoros = 0;
  let interrupted = 0;
  for (const session of input.sessions) {
    if (session.kind !== 'focus' && session.kind !== 'sprint' && session.kind !== 'tracked') continue;
    const day = deadlineDayKey(session.startedAt, input.tzOffsetMinutes);
    if (!day || !inWeek.has(day)) continue;
    const minutes = Math.max(0, Number(session.actualSeconds) || 0) / 60;
    focusMinutes += minutes;
    byDay.get(day)!.focusMinutes += minutes;
    if (session.taskId) bucket(input.taskProject.get(session.taskId)).focusMinutes += minutes;
    else bucket(undefined).focusMinutes += minutes;
    if (session.kind === 'focus') {
      if (session.completed) pomodoros += 1;
      else interrupted += 1;
    }
  }

  const dayList = days.map((day) => {
    const row = byDay.get(day)!;
    return { ...row, focusMinutes: Math.round(row.focusMinutes) };
  });
  const best = [...dayList].sort(
    (a, b) => b.focusMinutes - a.focusMinutes || b.day.localeCompare(a.day),
  )[0];

  return {
    from: days[0],
    to: days[days.length - 1],
    days: dayList,
    completedCount: completed.length,
    completed,
    focusMinutes: Math.round(focusMinutes),
    pomodoros,
    interrupted,
    activeDays: dayList.filter((d) => d.focusMinutes > 0).length,
    bestDay: best && best.focusMinutes > 0 ? { day: best.day, focusMinutes: best.focusMinutes } : null,
    byProject: [...byProject.values()]
      .filter((p) => p.focusMinutes > 0 || p.tasksDone > 0)
      .map((p) => ({ ...p, focusMinutes: Math.round(p.focusMinutes) }))
      .sort(
        (a, b) =>
          b.focusMinutes - a.focusMinutes ||
          b.tasksDone - a.tasksDone ||
          a.name.localeCompare(b.name, 'pt-BR'),
      ),
  };
}

// ------------------------------------------------------------------------------------------------ ritmo

export type PaceStatus = 'on_track' | 'tight' | 'late' | 'no_plan';

export interface ProjectPaceInput {
  projectId: string;
  name: string;
  color?: string;
  status: PaceStatus;
  deadline: string | null;
  remainingHours: number;
  weeklyPlanned: number;
  weeklyActual: number | null;
  requiredWeekly: number | null;
  finishAtActualPace: string | null;
  slackWeeksActual: number | null;
  currentWaveDelayDays: number | null;
}

export interface ProjectRhythm extends ProjectPaceInput {
  /** Horas de foco nesta semana no projeto. */
  hoursThisWeek: number;
  /** Quanto da meta semanal foi cumprido (0 a 1+; null sem meta). */
  goalProgress: number | null;
  /** Frase curta do que fazer. */
  advice: string;
}

/** Junta o ritmo previsto do projeto com as horas de foco da semana e diz, em uma frase, o que pesa. */
export function buildProjectRhythm(pace: ProjectPaceInput, focusMinutesThisWeek: number): ProjectRhythm {
  const hoursThisWeek = round1(focusMinutesThisWeek / 60);
  const goal = pace.weeklyPlanned > 0 ? pace.weeklyPlanned : null;
  const goalProgress = goal ? Math.round((hoursThisWeek / goal) * 100) / 100 : null;

  let advice: string;
  if (pace.status === 'no_plan') advice = 'Sem plano de ondas: planeje as ondas para medir o ritmo.';
  else if (pace.status === 'late')
    advice = pace.requiredWeekly
      ? `Atrasado: para cumprir o prazo, são ${round1(pace.requiredWeekly)} h por semana.`
      : 'Atrasado em relação ao prazo.';
  else if (pace.status === 'tight') advice = 'Folga curta: manter o ritmo desta semana.';
  else if (goalProgress !== null && goalProgress < 0.5 && hoursThisWeek === 0)
    advice = 'No prazo, mas sem foco nesta semana: reserve um bloco.';
  else advice = 'No prazo.';
  if (pace.currentWaveDelayDays && pace.currentWaveDelayDays > 0) {
    advice += ` A onda atual está ${pace.currentWaveDelayDays} dias atrasada.`;
  }
  return { ...pace, hoursThisWeek, goalProgress, advice };
}
