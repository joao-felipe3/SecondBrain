// Contrato dos vitais do herói (ADR-023), comum às Fases 13 e 14: quais são, de onde vem cada mudança e como
// identificar a causa. Só tipos e funções puras; quem grava é o `VitalLogService`.

export const VITALS = ['hp', 'energy', 'sanity', 'durability'] as const;
export type Vital = (typeof VITALS)[number];

/** Origem de uma mudança. `health` (biometria) só passa a ser gravada na Fase 17. */
export const VITAL_SOURCES = ['manual', 'app', 'upkeep', 'health'] as const;
export type VitalSource = (typeof VITAL_SOURCES)[number];

export const VITAL_CAUSES = [
  'checkin',
  'focus',
  'quest',
  'potion',
  'interruption',
  // Fase 13: a mesma quebra de foco, vista pelo Guardião do OS
  'distraction',
  'deadline',
  'retreat',
  // Fase 14: foco longo sem pausa e check-in opcional de estresse
  'long-focus',
  'stress',
  // Fase 14: o esforço da tarefa concluída e o acerto pela resposta da pessoa
  'effort',
  'rpe',
  // Fase 14: Quest de Recuperação e pausa ultradiana respeitada
  'recovery',
  'break',
] as const;
export type VitalCause = (typeof VITAL_CAUSES)[number];

/** Por que um vital mudou. Com `causeKey`, a mesma causa só mexe uma vez no mesmo vital. */
export interface VitalOrigin {
  source: VitalSource;
  cause: VitalCause;
  causeKey?: string | null;
}

export interface InterruptedSession {
  _id: unknown;
  startedAt: Date | null;
  interruptionCount: number;
}

/**
 * Chave de uma interrupção do foco, lida antes de contá-la. Dois avisos da mesma quebra (o app e o Guardião) leem a
 * mesma contagem e caem na mesma chave; uma nova quebra depois da retomada tem outra.
 */
export function interruptionCauseKey(session: InterruptedSession): string {
  const started = session.startedAt ? new Date(session.startedAt).getTime() : 0;
  return `interruption:${String(session._id)}:${started}:${session.interruptionCount}`;
}
