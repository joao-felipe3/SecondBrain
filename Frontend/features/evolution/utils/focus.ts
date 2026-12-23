// Textos e contas da aba Foco (dados de GET /evolution/focus; ver Backend/src/evolution/rules/focus.util.ts).
import { DOPAMINE_CATEGORY_LABELS, type DopamineCategoryId } from '~/composables/useMonitoring';
import { clock, type EvolutionPeriod, type RankedRow } from '~/features/evolution/utils/evolution';

const TROUBLE_LABELS = {
  notification: 'Avisos e notificações',
  person: 'Alguém chamou',
  energy: 'A energia caiu',
  blocked: 'Travei na tarefa',
  urgency: 'Urgência real',
  physical: 'Necessidade física',
  screen: 'Abri uma distração na tela',
  other: 'Outro motivo',
} as const;
type Trouble = keyof typeof TROUBLE_LABELS;

const LEVEL_LABELS = {
  high: 'Energia alta',
  medium: 'Energia média',
  low: 'Energia baixa',
} as const;

/** Minutos por semana, em média: 7 faixas do dia por 7 dias da semana, a partir da segunda. */
export interface HoursHeat {
  weeks: number;
  slots: number[][];
}

export interface EvolutionFocusView {
  period: EvolutionPeriod;
  until: string;
  needs: {
    minInterruptions: number;
    minSessionsPerLength: number;
    minWeeksForHours: number;
    minEnergyDays: number;
    minDaysPerLevel: number;
  };
  troubles: Array<{ reason: Trouble; count: number }>;
  screens: { weeks: number; categories: Array<{ id: DopamineCategoryId; minutes: number }> };
  hours: Record<'focus' | 'screens', HoursHeat>;
  lengths: Array<{ upTo: number | null; sessions: number; finished: number }>;
  energy: {
    days: number;
    levels: Array<{ level: keyof typeof LEVEL_LABELS; days: number; minutes: number }>;
  };
}

/** O que um gráfico tem a dizer: a frase, ou o que falta para haver uma. */
export interface Reading {
  finding: string;
  unknown: string;
}
const known = (finding: string): Reading => ({ finding, unknown: '' });
const missing = (unknown: string): Reading => ({ finding: '', unknown });

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

// ---- O que mais atrapalha meu foco? ----

export function troubleRows({ troubles }: EvolutionFocusView): RankedRow[] {
  const total = sum(troubles.map(({ count }) => count));
  return troubles.map(({ reason, count }) => ({
    key: reason,
    name: TROUBLE_LABELS[reason],
    value: count,
    text: plural(count, 'vez', 'vezes'),
    detail: `${count} de ${plural(total, 'interrupção', 'interrupções')}`,
  }));
}

export function troubleReading(view: EvolutionFocusView): Reading {
  const total = sum(view.troubles.map(({ count }) => count));
  const need = view.needs.minInterruptions;
  if (total < need) {
    const seen = total
      ? `Há ${plural(total, 'interrupção anotada', 'interrupções anotadas')} neste período.`
      : 'Nenhuma interrupção anotada neste período.';
    return missing(`${seen} Com ${need}, o gráfico aparece.`);
  }
  const { reason, count } = view.troubles[0]!;
  return known(`O que mais aparece é “${TROUBLE_LABELS[reason]}”: ${percent(count, total)}% das vezes.`);
}

export const screenRows = ({ screens }: EvolutionFocusView): RankedRow[] =>
  screens.categories.map(({ id, minutes }) => ({
    key: id,
    name: DOPAMINE_CATEGORY_LABELS[id],
    value: minutes,
    text: clock(minutes),
    detail: `${clock(minutes / screens.weeks)} por semana, em média`,
  }));

export function screenReading({ screens }: EvolutionFocusView): Reading {
  if (!screens.weeks) {
    return missing('O gráfico aparece depois de uma semana inteira desde a primeira distração vista.');
  }
  const [first] = screens.categories;
  if (!first) return known('O Guardião não viu nenhuma distração neste período.');
  const mean = clock(first.minutes / screens.weeks);
  return known(`${DOPAMINE_CATEGORY_LABELS[first.id]}: ${mean} por semana, em média.`);
}

// ---- Em que horários? ----

export const WEEK_DAYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'] as const;
const SLOTS = [
  [0, 6],
  [6, 9],
  [9, 12],
  [12, 15],
  [15, 18],
  [18, 21],
  [21, 24],
] as const;

export interface HoursRow {
  label: string;
  minutes: number[];
}

/** A madrugada só aparece para quem tem algo nela. */
export const hoursRows = ({ slots }: HoursHeat): HoursRow[] =>
  slots
    .map((minutes, i) => ({ label: `${SLOTS[i]![0]}–${SLOTS[i]![1]}h`, minutes }))
    .filter(({ minutes }, i) => i > 0 || sum(minutes) > 0);

export function hoursReading(view: EvolutionFocusView, what: 'focus' | 'screens'): Reading {
  const { weeks, slots } = view.hours[what];
  const need = view.needs.minWeeksForHours;
  if (weeks < need) {
    const seen = plural(weeks, 'semana inteira', 'semanas inteiras');
    return missing(`Preciso de ${need} semanas para não concluir por poucos dias. Até agora: ${seen}.`);
  }
  const totals = slots.map(sum);
  const best = totals.indexOf(Math.max(...totals));
  if (!totals[best]) return known('Nada registrado neste período.');
  const [from, to] = SLOTS[best]!;
  const share = percent(totals[best]!, sum(totals));
  return known(
    what === 'focus'
      ? `Das ${from}h às ${to}h acontece ${share}% do seu foco.`
      : `Das ${from}h às ${to}h acontecem ${share}% das suas distrações no computador.`,
  );
}

// ---- Que duração funciona para mim? ----

export interface LengthMark {
  key: string;
  label: string;
  name: string;
  sessions: number;
  share: number;
}

const LENGTH_NAMES: Record<string, { label: string; name: string }> = {
  20: { label: 'até 20', name: 'até 20 min' },
  35: { label: '21–35', name: '21 a 35 min' },
  60: { label: '36–60', name: '36 a 60 min' },
  null: { label: '60+', name: 'mais de 60 min' },
};

/** Só as durações com sessões bastantes para comparar. */
export const lengthMarks = ({ lengths, needs }: EvolutionFocusView): LengthMark[] =>
  lengths
    .filter(({ sessions }) => sessions >= needs.minSessionsPerLength)
    .map(({ upTo, sessions, finished }) => ({
      key: String(upTo),
      ...LENGTH_NAMES[String(upTo)]!,
      sessions,
      share: percent(finished, sessions),
    }));

export function lengthReading(view: EvolutionFocusView): Reading {
  const marks = lengthMarks(view);
  if (marks.length < 2) {
    return missing(
      `Preciso de duas durações diferentes com pelo menos ${view.needs.minSessionsPerLength} sessões cada.`,
    );
  }
  const ordered = [...marks].sort((a, b) => b.share - a.share);
  const [best, worst] = [ordered[0]!, ordered.at(-1)!];
  return known(
    best.share === worst.share
      ? `Todas as durações chegam ao fim na mesma proporção: ${best.share}%.`
      : `Suas sessões de ${best.name} chegam ao fim ${best.share}% das vezes; as de ${worst.name}, ${worst.share}%.`,
  );
}

// ---- A energia do dia pesa? ----

const energyLevels = ({ energy, needs }: EvolutionFocusView) =>
  energy.levels.filter(({ days }) => days >= needs.minDaysPerLevel);

export const energyRows = (view: EvolutionFocusView): RankedRow[] =>
  energyLevels(view).map(({ level, days, minutes }) => ({
    key: level,
    name: LEVEL_LABELS[level],
    value: minutes,
    text: clock(minutes),
    detail: `${clock(minutes)} de foco por dia, em ${days} dias`,
  }));

export function energyReading(view: EvolutionFocusView): Reading {
  const { minEnergyDays, minDaysPerLevel } = view.needs;
  const { days } = view.energy;
  if (days < minEnergyDays) {
    const seen = days ? `Você respondeu a energia em ${plural(days, 'dia', 'dias')}.` : '';
    return missing(`${seen} Com ${minEnergyDays} dias respondidos, o gráfico aparece.`.trim());
  }
  const levels = energyLevels(view);
  if (levels.length < 2) {
    return missing(`Preciso de dois níveis de energia com pelo menos ${minDaysPerLevel} dias cada.`);
  }
  const [first, last] = [levels[0]!, levels.at(-1)!];
  const text = ({ level, minutes }: typeof first) =>
    `${LEVEL_LABELS[level].toLowerCase()}, ${clock(minutes)}`;
  return known(`Foco por dia: com ${text(first)}; com ${text(last)}.`);
}
