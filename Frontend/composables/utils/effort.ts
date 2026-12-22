// Esforço das missões (Fase 14, itens 11, 12 e 16 a 19): o que o servidor prevê para o dia e as contas da tela.
import type { Assignments, DayChip, DayWindow } from './dayAllocation';
import type { CharacterSnapshot } from './character';
import { capacityFactorFor } from './dayEnergy';
import { criticalVitals } from './vitals';

export interface TaskEffort {
  /** Previsão para cada bloco de 6 h do dia (madrugada, manhã, tarde e noite). */
  rpe: number[];
  cost: number[];
}

export interface DayEffortView {
  /** `null` num dia passado ou com o jogo pausado: não há o que comparar. */
  energy: { level: number; estimated: boolean } | null;
  routineCost: number;
  tasks: Record<string, TaskEffort>;
}

/** Bloco de 6 h em que um minuto do dia cai (0 a 3). */
export const periodOf = (minute: number): number => Math.min(3, Math.max(0, Math.floor(minute / 360)));

export interface EnergyFit {
  reserved: number;
  available: number;
  fits: boolean;
  estimated: boolean;
}

/** Energia reservada no dia: as missões que já têm janela mais a rotina que falta. Só avisa, nunca bloqueia. */
export function energyFit(
  effort: DayEffortView | null,
  placed: Assignments,
  chips: DayChip[],
  windows: DayWindow[],
): EnergyFit | null {
  if (!effort?.energy) return null;
  const missions = chips.reduce((sum, chip) => {
    const window = windows[placed[chip.id] ?? -1];
    return window ? sum + (effort.tasks[chip.id]?.cost[periodOf(window.start)] ?? 0) : sum;
  }, 0);
  const reserved = effort.routineCost + missions;
  const { level, estimated } = effort.energy;
  return { reserved, available: level, fits: reserved <= level, estimated };
}

export type LightDayReason = 'survival' | 'sanity';

/** O dia pede missões leves? Espelho da regra do servidor, para o plano local. */
export function lightDayFor(snap: CharacterSnapshot | null, date: string): LightDayReason | null {
  if (snap?.status !== 'active' || snap.dayEnergy?.day !== date) return null;
  if (snap.dayEnergy.mode === 'survival' && capacityFactorFor(snap, date) < 1) return 'survival';
  return criticalVitals(snap).includes('sanity') ? 'sanity' : null;
}

/** Uma linha para o plano do dia; vazia num dia comum. */
export function lightDayNote(light: { reason: LightDayReason; heldBack: number } | null): string {
  if (!light?.heldBack) return '';
  const why = light.reason === 'survival' ? 'Dia de Survival' : 'Sanidade crítica';
  const what =
    light.heldBack === 1 ? '1 missão pesada ficou' : `${light.heldBack} missões pesadas ficaram`;
  return `${why}: ${what} para outro dia. Você ainda pode iniciar qualquer uma.`;
}

/** "5,5" */
export const rpeText = (rpe: number): string => String(rpe).replace('.', ',');
