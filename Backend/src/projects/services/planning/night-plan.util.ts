// O plano da noite (Fase 16, ADR-036): até 3 focos para o dia, por regra. Função pura: a mesma entrada dá sempre o mesmo
// plano, então a tela, a troca e a conferência refazem a conta em vez de guardar o resultado.
import { periodOfMinute } from '../../../gamification/rules/effort.util';
import { ROUTINE_TUNING, usableMinutes, type FreeWindow } from '../../../routine/routine.util';
import {
  MINUTES_PER_POMODORO,
  deadlineDayKey,
  isBlocked,
  isOpen,
  remainingPomodoros,
  scoreTask,
  topForToday,
  type PlanContext,
  type PlanTask,
} from './day-plan.util';

/** Mudou a escolha dos focos? Suba: cada plano guarda a versão que o montou. */
export const NIGHT_PLAN_VERSION = 1;

export const NIGHT_PLAN_TUNING = {
  maxFocuses: 3,
  /** 4h da manhã: depois de quem dorme tarde, antes de quem acorda cedo. */
  buildAtMinute: 4 * 60,
  candidates: 12,
  /** O que a pessoa deixou preparado vem antes de qualquer conta. */
  prepared: 1000,
  /** Estava no dia de ontem e ficou aberto. */
  leftover: 20,
  /** Do tempo que ainda resta, quanto vira plano: a mesma folga da rotina. */
  plannedShare: 0.8,
} as const;

export interface NightCandidate {
  id: string;
  name: string;
  /** Tudo o que falta da tarefa. */
  minutes: number;
  score: number;
  reasons: string[];
  /** Vence hoje, já venceu ou foi preparada pela pessoa: entra mesmo com pouca Energia. */
  must: boolean;
  /** Presa a uma âncora: não entra em janela que comece antes dela. */
  notBefore: number | null;
  /** Energia prevista em cada bloco de 6 h do dia; `null` com o jogo pausado. */
  cost: number[] | null;
}

export interface NightPlanInput {
  date: string;
  /** Desempata tarefas com os mesmos pontos, sempre do mesmo jeito. */
  seed: string;
  capacityMinutes: number;
  /** Energia esperada para o dia; `null` com o jogo pausado. */
  energy: number | null;
  routineCost: number;
  windows: FreeWindow[];
  candidates: NightCandidate[];
}

/** O que só se sabe de manhã. */
export interface Morning {
  nowMinute: number;
  /** Modo do dia e semana leve: quanto da capacidade vale. */
  factor: number;
  /** A Energia do check-in; `null` antes dele. */
  energy: number | null;
}

export interface Focus {
  id: string;
  /** O que cabe hoje. */
  minutes: number;
  /** Posição da janela livre; `null` quando a tarefa inteira não cabe em nenhuma. */
  window: number | null;
  cost: number | null;
}

/** FNV-1a: basta para desempatar, e dá o mesmo número em qualquer máquina. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    value = Math.imul(value ^ text.charCodeAt(i), 0x01000193);
  }
  return value >>> 0;
}

/** Arredonda para os próximos 5 minutos, como a tela do dia faz ao reorganizar. */
export const nextFive = (minute: number): number => Math.ceil(minute / 5) * 5;

/** Tarefas que podem virar foco: as do Plano do dia, as preparadas e as que sobraram de ontem. Manutenção não é foco. */
export function nightCandidates(
  tasks: PlanTask[],
  ctx: PlanContext,
  /** Tarefa preparada e o começo da âncora dela. */
  prepared: ReadonlyMap<string, number>,
  leftover: ReadonlySet<string>,
): Omit<NightCandidate, 'cost'>[] {
  const { candidates, prepared: preparedPoints, leftover: leftoverPoints } = NIGHT_PLAN_TUNING;
  const top = new Map(topForToday(tasks, ctx, candidates).map((item) => [item.task.id, item]));
  return tasks
    .filter((task) => isOpen(task) && !isBlocked(task, ctx) && task.kind !== 'upkeep')
    .filter(({ id }) => top.has(id) || prepared.has(id) || leftover.has(id))
    .map((task) => {
      const { score, reasons } = top.get(task.id) ?? scoreTask(task, ctx);
      const anchor = prepared.get(task.id) ?? null;
      const stayed = anchor === null && leftover.has(task.id);
      const due = deadlineDayKey(task.deadline, ctx.tzOffsetMinutes);
      return {
        id: task.id,
        name: task.name,
        minutes: remainingPomodoros(task) * MINUTES_PER_POMODORO,
        score: score + (anchor !== null ? preparedPoints : stayed ? leftoverPoints : 0),
        reasons: [
          ...(anchor !== null ? ['Você deixou preparada'] : stayed ? ['Ficou de ontem'] : []),
          ...reasons,
        ],
        must: anchor !== null || (due !== null && due <= ctx.today),
        notBefore: anchor,
      };
    });
}

/** Do mais importante para o menos; empate sempre cai do mesmo jeito. */
export function rankCandidates({ candidates, seed }: Pick<NightPlanInput, 'candidates' | 'seed'>) {
  const tie = new Map(candidates.map(({ id }) => [id, hash(`${seed}:${id}`)]));
  return [...candidates].sort(
    (a, b) => b.score - a.score || tie.get(a.id)! - tie.get(b.id)! || (a.id < b.id ? -1 : 1),
  );
}

/** Os focos do dia, na ordem de importância, cada um na primeira janela em que cabe. */
export function pickFocuses(
  input: NightPlanInput,
  morning: Morning,
  skipped: ReadonlySet<string> = new Set(),
): Focus[] {
  const from = nextFive(morning.nowMinute);
  const starts = input.windows.map(({ start, end }) => Math.min(end, Math.max(start, from)));
  const spans = input.windows.map(({ minutes, end }, i) => Math.min(minutes, end - starts[i]));
  // de 25 min em diante cabe uma missão de um pomodoro
  const free = spans.map((span) =>
    span >= ROUTINE_TUNING.missionWindowMinutes ? Math.max(span, MINUTES_PER_POMODORO) : span,
  );
  const rest = usableMinutes(spans) * NIGHT_PLAN_TUNING.plannedShare;
  let left = Math.min(input.capacityMinutes * morning.factor, rest);
  const energy = morning.energy ?? input.energy;
  let energyLeft = energy === null ? Infinity : energy - input.routineCost;

  const focuses: Focus[] = [];
  for (const task of rankCandidates(input)) {
    if (focuses.length >= NIGHT_PLAN_TUNING.maxFocuses || left < MINUTES_PER_POMODORO) break;
    if (skipped.has(task.id)) continue;
    const whole = task.minutes <= left;
    const at = input.windows.findIndex(
      ({ fit }, i) =>
        whole &&
        task.minutes <= free[i] &&
        (task.notBefore === null || starts[i] >= task.notBefore) &&
        (fit === 'maker' || task.minutes <= MINUTES_PER_POMODORO),
    );
    const minutes = whole
      ? task.minutes
      : Math.floor(left / MINUTES_PER_POMODORO) * MINUTES_PER_POMODORO;
    const period = periodOfMinute(at < 0 ? from : starts[at]);
    const cost = task.cost && Math.round((task.cost[period] * minutes) / task.minutes);
    if (!task.must && cost !== null && cost > energyLeft) continue;
    focuses.push({ id: task.id, minutes, window: at < 0 ? null : at, cost });
    left -= minutes;
    energyLeft -= cost ?? 0;
    if (at >= 0) free[at] -= minutes;
  }
  return focuses;
}

/** O que mudou entre dois planos do mesmo dia. */
export function focusDiff(before: Focus[], after: Focus[]): { out: string[]; in: string[] } {
  const missing = (list: Focus[], other: Focus[]) =>
    list.filter(({ id }) => !other.some((focus) => focus.id === id)).map(({ id }) => id);
  return { out: missing(before, after), in: missing(after, before) };
}
