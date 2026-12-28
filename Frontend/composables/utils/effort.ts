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

export type LightDayReason = 'survival' | 'sanity' | 'debt' | 'recovery';

export interface LightDayView {
  reason: LightDayReason;
  heldBack: number;
  /** As missões pesadas que saíram das sugestões. */
  heldIds: string[];
}

/** O dia pede missões leves? Espelho da regra do servidor, para o plano local. */
export function lightDayFor(snap: CharacterSnapshot | null, date: string): LightDayReason | null {
  if (snap?.status !== 'active' || snap.dayEnergy?.day !== date) return null;
  if (snap.dayEnergy.mode === 'survival' && capacityFactorFor(snap, date) < 1) return 'survival';
  if (criticalVitals(snap).includes('sanity')) return 'sanity';
  return (snap.durability as { holdsHeavy?: boolean } | null)?.holdsHeavy ? 'debt' : null;
}

/** O que a dívida de manutenção tirou das sugestões; vazia quando não tirou nada. */
export function debtNote(light: LightDayView | null | undefined, short = false): string {
  if (light?.reason !== 'debt' || !light.heldBack) return '';
  const what = light.heldBack === 1 ? '1 pesada' : `${light.heldBack} pesadas`;
  return short ? `${what} fora hoje.` : `Manutenção em dívida: ${what} fora das sugestões.`;
}

/** Texto curto para um dia de recuperação deliberada do plano de ciclo. */
export function recoveryDayNote(light: LightDayView | null | undefined, short = false): string {
  if (light?.reason !== 'recovery') return '';
  if (!light.heldBack) return short ? 'Dia de recuperação.' : 'Dia de recuperação deliberada.';
  const what = light.heldBack === 1 ? '1 pesada' : `${light.heldBack} pesadas`;
  return short
    ? `Dia de recuperação · ${what} fora.`
    : `Dia de recuperação: ${what} fora das sugestões.`;
}

/** "5,5" */
export const rpeText = (rpe: number): string => String(rpe).replace('.', ',');
