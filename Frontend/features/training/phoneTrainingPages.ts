// As regras das seis páginas do Campo de Treino no celular (Semana, Evolução, Cardio, Ciclo, Exercícios e Dor).
import { formatShortDate, shiftDateKey } from '~/features/home/kitchen.types';
import type { TrainingDayImpact } from '~/features/home/health-review.types';
import { DAY_LETTERS, DAY_NAMES, hourText, kgText, plainText } from './phoneTraining';
import {
  MUSCLE_LABELS,
  type CardioZone,
  type ExerciseItem,
  type ExerciseRecordStat,
  type MacrocycleItem,
  type MesocycleFocus,
  type MesocycleItem,
  type MesocycleWeekPlan,
  type MicrocycleSession,
  type MicrocycleWeek,
  type MuscleGroup,
  type TrainingWeekIntensity,
} from './training.types';

export const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`;

/** costas, bíceps e core */
export function listText(words: readonly string[]): string {
  if (words.length < 2) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} e ${words.at(-1)}`;
}
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const muscleText = (muscles: readonly MuscleGroup[]) =>
  listText([...new Set(muscles)].map((m) => MUSCLE_LABELS[m].toLowerCase()));

const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY_MS);

// ------------------------------------------------------------------------------------------------------- a semana

export interface WeekDay {
  key: string;
  letter: string;
  name: string;
  number: number;
  today: boolean;
  past: boolean;
  sessions: MicrocycleSession[];
}

/** Os sete dias com tudo o que foi marcado neles: aqui o treino pulado continua à mão, para poder voltar atrás. */
export function weekDays(week: MicrocycleWeek | null, weekStart: string, today: string): WeekDay[] {
  return DAY_LETTERS.map((letter, i) => {
    const key = shiftDateKey(weekStart, i);
    return {
      key,
      letter,
      name: DAY_NAMES[i]!,
      number: Number(key.slice(8)),
      today: key === today,
      past: key < today,
      sessions: (week?.sessions ?? [])
        .filter((s) => s.date === key)
        .sort((a, b) => a.plannedMinute - b.plannedMinute),
    };
  });
}

export const weekRange = (weekStart: string) =>
  `${formatShortDate(weekStart)} a ${formatShortDate(shiftDateKey(weekStart, 6))}`;

const WEEK_WEIGHT: Record<TrainingWeekIntensity, string> = {
  light: 'leve',
  medium: 'média',
  heavy: 'pesada',
};

export function weekLabel(week: MicrocycleWeek | null, weekStart: string, thisMonday: string): string {
  const cycle = week?.cycleContext;
  if (cycle) return `Semana ${WEEK_WEIGHT[cycle.week.intensity]} do bloco ${cycle.mesocycleTitle}`;
  const away = daysBetween(thisMonday, weekStart) / 7;
  return { '-1': 'Semana passada', 0: 'Esta semana', 1: 'Semana que vem' }[away] ?? 'Fora do ciclo';
}

/** na terça, no sábado */
export function onDay(dateKey: string): string {
  const at = (new Date(`${dateKey}T12:00:00Z`).getUTCDay() + 6) % 7;
  return `${at > 4 ? 'no' : 'na'} ${DAY_NAMES[at]!.toLowerCase()}`;
}

/** O que o treino de hoje custa e muda no dia. */
export function energyLine(impact: TrainingDayImpact | null): string {
  if (!impact?.hasTraining) return '';
  const parts = impact.energyCost ? [`Gasta ${impact.energyCost} de Energia.`] : [];
  const window = impact.avoidDeepFocusWindow;
  if (window) parts.push(`Até as ${hourText(window.endMinute)}, tarefas leves.`);
  else if (impact.workCapacityFactor < 1) {
    parts.push(`Hoje cabem ${Math.round(impact.workCapacityFactor * 100)}% do trabalho.`);
  }
  return parts.join(' ');
}

type Load = Pick<MicrocycleSession, 'date' | 'kind' | 'intensity' | 'muscleGroups'> & { id?: string };

/** O mesmo cuidado do servidor (48 h entre treinos do mesmo músculo), dito antes de escolher o dia. */
function restConflict(load: Load, date: string, sessions: readonly MicrocycleSession[]): string {
  const muscles = load.muscleGroups.filter((m) => m !== 'cardio' && m !== 'core');
  for (const other of sessions) {
    if (other.id === load.id || other.status === 'skipped') continue;
    const gap = Math.abs(daysBetween(date, other.date));
    if (gap === 0 && load.intensity === 'heavy' && other.intensity === 'heavy') {
      return `${capital(onDay(date))} já tem outro treino pesado.`;
    }
    const shared = muscles.filter((m) => other.muscleGroups.includes(m));
    if (gap > 1 || !shared.length) continue;
    return gap === 0
      ? `${capital(onDay(date))} já tem treino de ${muscleText(shared)}.`
      : `${capital(onDay(other.date))} também tem ${muscleText(shared)}: menos de 48 h de descanso.`;
  }
  return '';
}

export interface RestAdvice {
  ok: boolean;
  text: string;
  /** um dia da semana, de hoje em diante, sem esse problema */
  better: string | null;
}

export function restAdvice(
  load: Load,
  sessions: readonly MicrocycleSession[],
  days: readonly WeekDay[],
): RestAdvice | null {
  if (load.kind === 'recovery' || load.kind === 'mobility') return null;
  const text = restConflict(load, load.date, sessions);
  if (text) {
    const better = days.find(
      (day) => !day.past && day.key !== load.date && !restConflict(load, day.key, sessions),
    );
    return { ok: false, text, better: better?.key ?? null };
  }
  const muscles = load.muscleGroups.filter((m) => m !== 'cardio' && m !== 'core');
  if (!muscles.length) return null;
  return {
    ok: true,
    text: 'Os músculos deste treino têm 48 h de descanso antes e depois.',
    better: null,
  };
}

export const REP_GOALS = [
  '5',
  '6',
  '8',
  '10',
  '12',
  '15',
  '6-8',
  '8-12',
  '12-15',
  '15-20',
  '30 s',
  '40 s',
  '60 s',
  '15 min',
  '20 min',
  '30 min',
  '40 min',
  '60 min',
] as const;
/** 8 a 12 */
export const shortGoal = (reps: string) => reps.replace(/(\d)\s*[-–]\s*(\d)/, '$1 a $2');

// ------------------------------------------------------------------------------------------------------- a evolução

/** O número grande e a palavra de baixo: 5,6 t levantadas, 850 kg levantados. */
export function liftedText(kg: number): { value: string; unit: string } {
  if (kg < 1000) return { value: `${Math.round(kg)} kg`, unit: 'levantados' };
  const tons = (kg / 1000).toLocaleString('pt-BR', { maximumFractionDigits: kg < 10_000 ? 1 : 0 });
  return { value: `${tons} t`, unit: 'levantadas' };
}

/** O histórico guarda só o número: prancha conta segundos, e cardio, minutos. */
export function repsWord(record: Pick<ExerciseRecordStat, 'exerciseName' | 'muscleGroup'>): string {
  if (record.muscleGroup === 'cardio') return 'min';
  return /prancha|isom[ée]tric|parada/i.test(record.exerciseName) ? 's' : 'repetições';
}

export interface RecordView {
  /** com carga, o que se compara é o peso; sem carga, as repetições ou o tempo */
  weighted: boolean;
  unit: string;
  best: string;
  points: Array<{ date: string; value: number }>;
}

export function recordView(record: ExerciseRecordStat, last = 6): RecordView {
  const weighted = record.maxWeightKg > 0;
  const unit = weighted ? 'kg' : repsWord(record);
  return {
    weighted,
    unit,
    best: `${(weighted ? record.maxWeightKg : record.bestReps).toLocaleString('pt-BR')} ${unit}`,
    points: record.history.slice(-last).map((point) => ({
      date: point.date,
      value: weighted ? point.topWeightKg : point.bestReps,
    })),
  };
}

/** A altura do gráfico: começo, fim e duas ou três linhas em números redondos. */
export function chartScale(values: readonly number[]): { low: number; high: number; lines: number[] } {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, max * 0.1, 2);
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((s) => span / s <= 3) ?? 1000;
  const low = Math.max(0, min - span * 0.2);
  const high = max + span * 0.1;
  const lines: number[] = [];
  for (let line = Math.ceil(low / step) * step; line <= high; line += step) lines.push(line);
  return { low, high, lines };
}

// --------------------------------------------------------------------------------------------------------- o cardio

export const ZONES: ReadonlyArray<{ id: CardioZone; label: string; hint: string }> = [
  { id: 'z1', label: 'Leve', hint: 'Zona 1: bem leve, para soltar o corpo.' },
  { id: 'z2', label: 'Base', hint: 'Zona 2: dá para conversar sem perder o fôlego.' },
  { id: 'z3', label: 'Média', hint: 'Zona 3: só saem frases curtas.' },
  { id: 'z4', label: 'Forte', hint: 'Zona 4: uma palavra de cada vez.' },
  { id: 'z5', label: 'Máxima', hint: 'Zona 5: no limite, por pouco tempo.' },
];
export const zoneLevel = (zone: CardioZone | null) => (zone ? Number(zone.slice(1)) : 0);

// ---------------------------------------------------------------------------------------------------------- o ciclo

export const FOCUS_WORDS: Record<MesocycleFocus, string> = {
  strength: 'Força',
  hypertrophy: 'Músculo',
  power: 'Potência',
  aerobic_base: 'Fôlego',
  endurance: 'Resistência',
  mobility: 'Mobilidade',
  deload: 'Leve',
  custom: 'Outro',
};

export const WEEK_PRESETS: Record<TrainingWeekIntensity, Partial<MesocycleWeekPlan>> = {
  light: { intensity: 'light', volumePercent: 60, targetRpe: 6, isDeload: true },
  medium: { intensity: 'medium', volumePercent: 100, targetRpe: 7.5, isDeload: false },
  heavy: { intensity: 'heavy', volumePercent: 115, targetRpe: 8.5, isDeload: false },
};

/** Onde hoje cai no ciclo: a semana de quantas, e a parte do caminho já andada (nula fora das datas). */
export function cycleProgress(macro: MacrocycleItem, today: string) {
  const length = Math.max(1, daysBetween(macro.startDate, macro.targetDate));
  const total = Math.max(1, Math.round(length / 7));
  const walked = daysBetween(macro.startDate, today);
  const inside = walked >= 0 && walked <= length;
  return {
    total,
    week: inside ? Math.min(total, Math.floor(walked / 7) + 1) : null,
    ratio: inside ? walked / length : null,
    over: walked > length,
  };
}

/** A trilha do ciclo, num quadro de 320 × 34: os pontos da curva e o lugar de hoje. */
export function trailPoint(ratio: number): { x: number; y: number } {
  return { x: 9 + ratio * 296, y: 20 - 6 * Math.sin(ratio * Math.PI * 2.4) };
}
export function trailPath(until = 1): string {
  const steps = Math.max(1, Math.round(until * 48));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const { x, y } = trailPoint((until * i) / steps);
    return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join('');
}

export const blockEnd = (block: Pick<MesocycleItem, 'startDate' | 'weeksCount'>) =>
  shiftDateKey(block.startDate, block.weeksCount * 7 - 1);

export const blockLine = (block: MesocycleItem) =>
  `${FOCUS_WORDS[block.focus]} · ${plural(block.weeksCount, 'semana', 'semanas')}, de ${formatShortDate(block.startDate)} a ${formatShortDate(blockEnd(block))}`;

export const holdsDay = (block: MesocycleItem, day: string) =>
  block.startDate <= day && day <= blockEnd(block);

/** Um bloco novo começa onde o último termina. */
export function nextBlockText(macro: MacrocycleItem, weeksCount: number): string {
  const last = macro.mesocycles.at(-1);
  const startDate = last ? shiftDateKey(blockEnd(last), 1) : macro.startDate;
  const end = blockEnd({ startDate, weeksCount });
  const spare = daysBetween(end, macro.targetDate);
  const range = `De ${formatShortDate(startDate)} a ${formatShortDate(end)}.`;
  if (spare < 0) {
    return `${range} Passa ${plural(-spare, 'dia', 'dias')} da data final do ciclo.`;
  }
  if (spare < 7) return `${range} Fecha o ciclo.`;
  return `${range} Depois dele sobram ${plural(Math.floor(spare / 7), 'semana', 'semanas')}.`;
}

// ----------------------------------------------------------------------------------------------------- os exercícios

export const MUSCLE_FILTERS: ReadonlyArray<{ id: string; label: string; muscles: MuscleGroup[] }> = [
  { id: 'legs', label: 'Pernas', muscles: ['quads', 'hamstrings', 'glutes', 'calves'] },
  { id: 'back', label: 'Costas', muscles: ['back'] },
  { id: 'chest', label: 'Peito', muscles: ['chest'] },
  { id: 'shoulders', label: 'Ombros', muscles: ['shoulders'] },
  { id: 'arms', label: 'Braços', muscles: ['biceps', 'triceps'] },
  { id: 'core', label: 'Core', muscles: ['core'] },
  { id: 'full', label: 'Corpo inteiro', muscles: ['full_body'] },
  { id: 'cardio', label: 'Cardio', muscles: ['cardio'] },
];

export function findExercises(
  catalog: readonly ExerciseItem[],
  search: string,
  filter: string,
): ExerciseItem[] {
  const muscles = MUSCLE_FILTERS.find((f) => f.id === filter)?.muscles;
  const text = plainText(search);
  return catalog.filter((item) => {
    if (muscles && !muscles.includes(item.muscleGroup)) return false;
    return [item.name, item.notes, ...item.equipment, ...item.substitutes].some((part) =>
      plainText(part).includes(text),
    );
  });
}

export type Gear = 'barbell' | 'dumbbell' | 'pulley' | 'body' | 'heart';
/** O desenho de cada exercício sai do primeiro aparelho cadastrado. */
export function gearOf(item: Pick<ExerciseItem, 'name' | 'equipment' | 'muscleGroup'>): Gear {
  if (item.muscleGroup === 'cardio') return 'heart';
  const first = plainText(item.equipment[0] ?? item.name);
  if (/halter|kettlebell|anilha/.test(first)) return 'dumbbell';
  if (/polia|cabo|maquina|aparelho|press|cadeira|mesa/.test(first)) return 'pulley';
  return /barra(?! fixa)|rack|smith/.test(first) ? 'barbell' : 'body';
}

export const recordOf = (records: readonly ExerciseRecordStat[] | undefined, item: ExerciseItem) =>
  records?.find(
    (r) => r.exerciseKey === `id:${item.id}` || plainText(r.exerciseName) === plainText(item.name),
  );

export const splitWords = (text: string) =>
  text
    .split(',')
    .map((word) => word.trim())
    .filter(Boolean);

export const oneRepText = (record: ExerciseRecordStat) =>
  record.estimated1RmKg ? kgText(Math.round(record.estimated1RmKg * 2) / 2) : '–';
