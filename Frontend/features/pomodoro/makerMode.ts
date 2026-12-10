// Contrato do Bloco Maker vs janela Manager (Fase 9, Fatia 5): a Fatia 3 importa `windowMode` na linha do tempo do `/day`.
import type { PomodoroKind } from '~/composables/utils/pomodoroMachine';

export const MAKER_DURATIONS_MIN = [60, 90, 120] as const;
export type MakerDurationMin = (typeof MAKER_DURATIONS_MIN)[number];

export const WARMUP_SECONDS = 60;
export const COOLDOWN_SECONDS = 45;
export const INTERRUPTION_COOLDOWN_MIN = 25;
export const MANAGER_MAX_WINDOW_MIN = 30;

export type InterruptionReason = 'person' | 'notification' | 'urgency' | 'physical' | 'other';
export type InterruptionSource = 'manual' | 'os-guardian';

export const INTERRUPTION_REASON_OPTIONS: Array<{ value: InterruptionReason; label: string }> = [
  { value: 'person', label: 'Pessoa / chamado' },
  { value: 'notification', label: 'Notificação' },
  { value: 'urgency', label: 'Urgência real' },
  { value: 'physical', label: 'Necessidade física / pausa' },
  { value: 'other', label: 'Outro motivo' },
];

export type WorkMode = 'maker' | 'manager';

/** Sessão `maker` é deep work; foco curto e sprint de 2 min são modo Manager. */
export function sessionMode(kind: PomodoroKind): WorkMode {
  return kind === 'maker' ? 'maker' : 'manager';
}

/** Janelas com menos de 30 min são exclusivamente Manager (Q13). */
export function windowMode(minutes: number): WorkMode {
  return minutes < MANAGER_MAX_WINDOW_MIN ? 'manager' : 'maker';
}
