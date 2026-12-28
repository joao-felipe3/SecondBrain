// Energia do dia (Fase 14, itens 8 a 10): o formato que vem no snapshot do personagem e os textos dos modos.
import type { CharacterSnapshot } from './character';

export type SleepReply = 'good' | 'ok' | 'bad';
export type Disposition = 'low' | 'normal' | 'high';
export type DayMode = 'normal' | 'berserk' | 'survival';
export type DayChoice = 'accept' | 'dismiss';

export interface DayEnergyView {
  /** Dia local da leitura (AAAA-MM-DD). */
  day: string;
  checkedIn: boolean;
  source: 'checkin' | 'slider' | null;
  sleep: SleepReply | null;
  disposition: Disposition | null;
  level: number | null;
  durabilityBonus: number;
  /** Média das manhãs recentes; `null` enquanto há menos de 3. */
  average: number | null;
  mode: DayMode;
  choice: DayChoice | null;
  /** Multiplicador da capacidade que vale agora (1 num dia normal). */
  factor: number;
  rested: boolean;
}

export const SLEEP_OPTIONS: ReadonlyArray<{ value: SleepReply; label: string }> = [
  { value: 'good', label: 'Bem' },
  { value: 'ok', label: 'Mais ou menos' },
  { value: 'bad', label: 'Mal' },
];

export const DISPOSITION_OPTIONS: ReadonlyArray<{ value: Disposition; label: string }> = [
  { value: 'high', label: 'Alta' },
  { value: 'normal', label: 'Normal' },
  { value: 'low', label: 'Baixa' },
];

export const dayEnergyOf = (snap: CharacterSnapshot | null): DayEnergyView | null =>
  snap?.dayEnergy ?? null;

/** Quanto da capacidade vale em `date`: só o dia da leitura muda. Sem personagem carregado, 1. */
export function capacityFactorFor(snap: CharacterSnapshot | null, date: string): number {
  const view = dayEnergyOf(snap);
  return view?.day === date && view.factor > 0 ? view.factor : 1;
}

/** Uma linha curta para o plano e o orçamento; vazia quando a capacidade é a de sempre. */
export function capacityNote(
  factor: number,
  short = false,
  lightWeek = false,
  recoveryDay = false,
): string {
  if (factor === 1) return '';
  const mode = factor < 1 ? 'Survival' : 'Berserk';
  const name = recoveryDay ? 'Recuperação' : lightWeek ? 'Semana leve' : mode;
  const percent = `${Math.round(factor * 100)}%`;
  // na placa pintada só há uma linha
  if (short) return recoveryDay || lightWeek ? `${name}: ${percent}` : `${name}: cabe ${percent}`;
  if (recoveryDay) return `Dia de recuperação: ${percent} da capacidade hoje`;
  return `${name}: ${percent} da capacidade hoje`;
}
