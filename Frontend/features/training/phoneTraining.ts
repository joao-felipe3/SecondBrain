// As regras das telas do Campo de Treino no celular: o que cada escudo da semana mostra, o que o cartão do dia diz e
// como a carga sobe e desce no dedo.
import { shiftDateKey } from '~/features/home/kitchen.types';
import type { TrainingDayImpact } from '~/features/home/health-review.types';
import {
  MUSCLE_LABELS,
  type ExerciseItem,
  type MacrocycleItem,
  type MicrocycleSession,
  type MicrocycleWeek,
  type PainLogItem,
  type ProgressionSuggestion,
  type TrainingWeekIntensity,
  type WorkoutExerciseLog,
} from './training.types';

export const DAY_LETTERS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
export const DAY_NAMES = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

export interface RackDay {
  key: string;
  label: string;
  name: string;
  today: boolean;
  mark: 'rest' | 'done' | 'planned';
  cardio: boolean;
  sessions: MicrocycleSession[];
}

/** Os sete dias da semana, cada um com os treinos dele. Um treino pulado é descanso, sem cobrança. */
export function rackDays(week: MicrocycleWeek | null, weekStart: string, today: string): RackDay[] {
  return DAY_LETTERS.map((label, i) => {
    const key = shiftDateKey(weekStart, i);
    const sessions = (week?.sessions ?? [])
      .filter((s) => s.date === key && s.status !== 'skipped')
      .sort((a, b) => a.plannedMinute - b.plannedMinute);
    const open = sessions.find((s) => s.status !== 'done');
    let mark: RackDay['mark'] = 'rest';
    if (sessions.length) mark = open ? 'planned' : 'done';
    return {
      key,
      label,
      name: DAY_NAMES[i]!,
      today: key === today,
      mark,
      cardio: (open ?? sessions[0])?.kind === 'cardio',
      sessions,
    };
  });
}

/** 18h30, 21h */
export function hourText(minute: number): string {
  const total = ((Math.round(minute) % 1440) + 1440) % 1440;
  const rest = total % 60;
  return `${Math.floor(total / 60)}h${rest ? String(rest).padStart(2, '0') : ''}`;
}

const INTENSITY: Record<TrainingWeekIntensity, string> = {
  light: 'dia leve',
  medium: 'dia médio',
  heavy: 'dia pesado',
};

export function sessionLine(session: MicrocycleSession): string {
  const count = session.plannedExercises.length;
  const parts = [`${session.durationMinutes} min`, INTENSITY[session.intensity]];
  if (count) parts.unshift(`${count} ${count === 1 ? 'exercício' : 'exercícios'}`);
  return parts.join(' · ');
}

/** O que o treino de hoje muda no resto do dia, em uma linha. */
export function impactLine(impact: TrainingDayImpact | null): string {
  const window = impact?.avoidDeepFocusWindow;
  if (window) return `Até as ${hourText(window.endMinute)}, prefira tarefas leves.`;
  if (impact?.hasTraining && impact.workCapacityFactor < 1) {
    return `Com o treino, hoje cabem ${Math.round(impact.workCapacityFactor * 100)}% do trabalho.`;
  }
  return '';
}

export function cycleStatus(
  week: MicrocycleWeek | null,
  macrocycles: readonly MacrocycleItem[],
): string {
  const cycle = week?.cycleContext;
  if (!cycle) return macrocycles.length ? 'Sem bloco hoje' : 'Nenhum ainda';
  if (cycle.week.isDeload) return 'Semana leve';
  const meso = macrocycles
    .find((m) => m.id === cycle.macrocycleId)
    ?.mesocycles.find((m) => m.id === cycle.mesocycleId);
  return `Semana ${cycle.week.weekNumber}${meso ? ` de ${meso.weeksCount}` : ''}`;
}

/** Quantas vezes doeu nas duas últimas semanas. */
export function painStatus(logs: readonly PainLogItem[], today: string): string {
  const since = shiftDateKey(today, -14);
  const count = logs.filter((log) => log.date > since).length;
  if (!count) return 'Sem queixas';
  return `${count} ${count === 1 ? 'registro' : 'registros'}`;
}

// ---------------------------------------------------------------------------------------------- o treino acontecendo

/** A carga anda como as anilhas: de 1 em 1 kg no começo, de 2,5 em 2,5 depois dos 20. */
export function stepWeight(kg: number, direction: 1 | -1): number {
  const plates = direction > 0 ? kg >= 20 : kg > 20;
  const step = plates ? 2.5 : 1;
  // uma carga fora da conta (61) primeiro encosta no degrau vizinho (62,5 ou 60)
  const next = direction > 0 ? (Math.floor(kg / step) + 1) * step : (Math.ceil(kg / step) - 1) * step;
  return Math.max(0, Math.min(1500, next));
}

export const kgText = (kg: number) => `${kg.toLocaleString('pt-BR')} kg`;

/** "20 min" e "30 s" são tempo, e não repetições. */
export function repUnit(targetReps: string): string {
  if (/\d\s*min/i.test(targetReps)) return 'minutos';
  if (/\d\s*s(eg|\b)/i.test(targetReps)) return 'segundos';
  return 'repetições';
}

/** 8 a 12 repetições, 40 s */
export function goalText(targetReps: string): string {
  const goal = targetReps.replace(/(\d)\s*[-–]\s*(\d)/, '$1 a $2');
  return /[a-z]{2}|\d\s*s/i.test(targetReps) ? goal : `${goal} repetições`;
}

export const isTimed = (ex: WorkoutExerciseLog) => ex.muscleGroup === 'cardio';

export function setText(ex: WorkoutExerciseLog, set: { weightKg: number; reps: number }): string {
  const unit = repUnit(ex.targetReps);
  if (isTimed(ex) || !set.weightKg) return `${set.reps} ${unit}`;
  return `${kgText(set.weightKg)} × ${set.reps}${unit === 'repetições' ? '' : ` ${unit}`}`;
}

export function lastMarkText(suggestion?: ProgressionSuggestion): string {
  const mark = suggestion?.lastMark;
  if (!mark) return suggestion ? 'primeira vez, vá leve' : '';
  const reps = mark.minReps === mark.maxReps ? `${mark.maxReps}` : `${mark.minReps} a ${mark.maxReps}`;
  return mark.topWeightKg
    ? `da última vez, ${kgText(mark.topWeightKg)} × ${reps}`
    : `da última vez, ${reps} repetições`;
}

export interface LoadHint {
  title: string;
  text: string;
  /** o que o botão aplica; vazio quando é só um aviso */
  use: string;
}

/** A sugestão de carga em poucas palavras; a regra inteira abre ao tocar nela. */
export function loadHint(suggestion?: ProgressionSuggestion): LoadHint | null {
  if (!suggestion || suggestion.action === 'hold') return null;
  const { action, suggestedWeightKg: kg, suggestedReps: reps } = suggestion;
  if (action === 'increase_reps') {
    return { title: 'Tente mais uma', text: 'A mesma carga, um pouco mais longe.', use: `${reps} rep.` };
  }
  const use = kg ? kgText(kg) : '';
  if (action === 'increase_load') {
    return { title: 'Dá para subir a carga', text: 'Você fechou todas as séries com folga.', use };
  }
  if (action === 'deload') return { title: 'Semana leve', text: 'Menos carga, para recuperar.', use };
  return { title: 'Vá com cuidado', text: 'Houve dor aqui há pouco tempo.', use };
}

const LEFT = ['até o limite', 'sobrou 1', 'sobraram 2', 'sobraram 3', 'sobraram 4 ou mais'];
export const leftText = (rir: number | null) =>
  rir === null ? 'feita' : LEFT[Math.min(4, Math.max(0, Math.round(rir)))]!;

export const isComplete = (ex: WorkoutExerciseLog) => ex.sets.every((set) => set.completed);

/** O próximo exercício com série por fazer, começando em `from` e dando a volta; -1 quando acabou tudo. */
export function nextOpen(exercises: readonly WorkoutExerciseLog[], from = 0): number {
  for (let i = 0; i < exercises.length; i++) {
    const at = (from + i) % exercises.length;
    if (!isComplete(exercises[at]!)) return at;
  }
  return -1;
}

/** 1:05, 18:42, 1:02:30 */
export function clockText(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** 1min30, 45 s */
export function durationText(seconds: number): string {
  const min = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (!min) return `${rest} s`;
  return rest ? `${min}min${String(rest).padStart(2, '0')}` : `${min} min`;
}

/** sem acento e em minúsculas, para procurar */
export const plainText = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export interface PickOption {
  name: string;
  hint: string;
  id?: string;
}

export function catalogOptions(catalog: readonly ExerciseItem[]): PickOption[] {
  return catalog
    .filter((item) => !item.archived)
    .map((item) => ({ id: item.id, name: item.name, hint: MUSCLE_LABELS[item.muscleGroup] }));
}

/** O que pode ficar no lugar de um exercício: os substitutos cadastrados e, depois, os do mesmo músculo. */
export function swapOptions(catalog: readonly ExerciseItem[], ex: WorkoutExerciseLog): PickOption[] {
  const item = catalog.find((c) => c.id === ex.exerciseId || c.name === ex.name);
  const options: PickOption[] = (item?.substitutes ?? []).map((name) => ({ name, hint: 'Substituto' }));
  for (const other of catalogOptions(catalog.filter((c) => c.muscleGroup === ex.muscleGroup))) {
    if (other.name === ex.name || options.some((option) => option.name === other.name)) continue;
    options.push({ name: other.name, hint: other.hint });
  }
  return options;
}
