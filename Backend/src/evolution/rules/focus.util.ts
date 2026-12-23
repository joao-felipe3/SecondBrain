import { localDayKey } from '../../gamification/rules/game-days.util';
import type {
  InterruptionReason,
  InterruptionSource,
  SwitchReason,
} from '../../pomodoro/pomodoro-session.schema';

// Aba Foco da tela Evolução (Fase 17, item 3): regras puras. São contagens do que aconteceu, não provas de causa.

/** Abaixo disto o gráfico enganaria, e a tela diz quanto falta. */
export const FOCUS_NEEDS = {
  minInterruptions: 8,
  minSessionsPerLength: 8,
  minWeeksForHours: 4,
  minEnergyDays: 15,
  minDaysPerLevel: 3,
} as const;

/** Sessão mais curta que isto foi um toque sem querer. */
const MIN_SESSION_SECONDS = 60;

/** `screen`: o Guardião viu a pessoa abrir uma fonte de distração no meio do Bloco Maker. */
export const TROUBLES = [
  'notification',
  'person',
  'energy',
  'blocked',
  'urgency',
  'physical',
  'screen',
  'other',
] as const;
export type Trouble = (typeof TROUBLES)[number];

const TROUBLE_OF_SWITCH: Record<SwitchReason, Trouble> = {
  'real-urgency': 'urgency',
  blocked: 'blocked',
  'energy-dropped': 'energy',
  'external-interruption': 'person',
};

export interface FocusSession {
  plannedSeconds: number;
  actualSeconds: number;
  completed: boolean;
  switchReason?: SwitchReason | null;
  interruptions?: ReadonlyArray<{ reason: InterruptionReason; source?: InterruptionSource }>;
  startedAt: Date;
}

const ranked = <K>(counts: ReadonlyMap<K, number>) => [...counts].sort(([, a], [, b]) => b - a);

/** O que interrompeu: as anotações do Bloco Maker e o motivo de quem trocou de tarefa no meio. */
export function troublesOf(sessions: readonly FocusSession[]) {
  const counts = new Map<Trouble, number>();
  const add = (trouble: Trouble) => counts.set(trouble, (counts.get(trouble) ?? 0) + 1);
  for (const { interruptions, switchReason } of sessions) {
    for (const { reason, source } of interruptions ?? []) {
      add(source === 'os-guardian' ? 'screen' : reason);
    }
    if (switchReason) add(TROUBLE_OF_SWITCH[switchReason]);
  }
  return ranked(counts).map(([reason, count]) => ({ reason, count }));
}

/** Faixas do tempo escolhido, em minutos: cada uma vai até o limite, e a última não tem. */
export const LENGTHS = [20, 35, 60, null] as const;
export type LengthLimit = (typeof LENGTHS)[number];

/** Quantas sessões de cada faixa chegaram ao fim do tempo escolhido. */
export function lengthsOf(sessions: readonly FocusSession[]) {
  return LENGTHS.map((upTo, i) => {
    const above = i ? LENGTHS[i - 1]! : 0;
    const inside = sessions.filter(({ plannedSeconds, actualSeconds }) => {
      const minutes = plannedSeconds / 60;
      return (
        actualSeconds >= MIN_SESSION_SECONDS && minutes > above && (upTo === null || minutes <= upTo)
      );
    });
    return {
      upTo,
      sessions: inside.length,
      finished: inside.filter((session) => session.completed).length,
    };
  });
}

/** Hora em que cada faixa do dia começa. A madrugada é uma faixa só. */
export const DAY_SLOTS = [0, 6, 9, 12, 15, 18, 21] as const;

const slotOf = (hour: number): number => DAY_SLOTS.filter((start) => start <= hour).length - 1;

export interface Span {
  startedAt: Date;
  seconds: number;
}

/**
 * Minutos por semana, em média, em cada faixa (linha) e dia da semana (coluna, a partir da segunda). O que passa de uma
 * hora para a outra é dividido. `tz` como em `getTimezoneOffset`.
 */
export function heatOf(spans: readonly Span[], weeks: number, tz: number): number[][] {
  const seconds = DAY_SLOTS.map(() => new Array<number>(7).fill(0));
  for (const span of spans) {
    let at = Math.floor(span.startedAt.getTime() / 1000) - tz * 60;
    let left = span.seconds;
    while (left > 0) {
      const local = new Date(at * 1000);
      const step = Math.min(left, 3600 - (at % 3600));
      seconds[slotOf(local.getUTCHours())][(local.getUTCDay() + 6) % 7] += step;
      at += step;
      left -= step;
    }
  }
  return seconds.map((row) => row.map((total) => (weeks ? Math.round(total / 60 / weeks) : 0)));
}

export type EnergyLevel = 'high' | 'medium' | 'low';

/** Energia de 1 a 5, com os mesmos limites do resto do app: até 2 é baixa, de 4 em diante é alta. */
const levelOf = (energy: number): EnergyLevel =>
  energy > 3.5 ? 'high' : energy < 2.5 ? 'low' : 'medium';

/** Foco por dia em cada nível de energia. Um dia respondido e sem foco conta como zero. */
export function energyOf(
  checkins: ReadonlyArray<{ dayKey: string; energy: number }>,
  sessions: readonly FocusSession[],
  tz: number,
) {
  const answers = new Map<string, number[]>();
  for (const { dayKey, energy } of checkins) {
    answers.set(dayKey, [...(answers.get(dayKey) ?? []), energy]);
  }
  const focus = new Map<string, number>();
  for (const { startedAt, actualSeconds } of sessions) {
    const day = localDayKey(startedAt, tz);
    focus.set(day, (focus.get(day) ?? 0) + actualSeconds);
  }
  const levels = new Map<EnergyLevel, number[]>();
  for (const [day, values] of answers) {
    const level = levelOf(values.reduce((sum, value) => sum + value, 0) / values.length);
    levels.set(level, [...(levels.get(level) ?? []), focus.get(day) ?? 0]);
  }
  return {
    days: answers.size,
    levels: (['high', 'medium', 'low'] as const).map((level) => {
      const days = levels.get(level) ?? [];
      const total = days.reduce((sum, seconds) => sum + seconds, 0);
      return {
        level,
        days: days.length,
        minutes: days.length ? Math.round(total / 60 / days.length) : 0,
      };
    }),
  };
}
