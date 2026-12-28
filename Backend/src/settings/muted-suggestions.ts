/**
 * Sugestões que a pessoa desliga uma a uma (Fase 17, item 9). Só as que não tinham chave própria nas configurações; a
 * lista completa, com o motivo de cada uma, é a de `Frontend/composables/utils/suggestions.ts`.
 */
export const MUTABLE_SUGGESTIONS = [
  'weekly-review',
  'risk-alerts',
  'time-deviation',
  'next-step',
  'task-flow',
  'flow-leveling',
  'techniques',
  'vague-task',
  'start-help',
  'start-help-learning',
  'anchor-substitute',
  'light-week',
  'cycle-plan',
  'week-adjust',
  'night-plan',
  'small-wins',
  'guardian-rule',
  'effort-forecast',
  'closing-prep',
  'distraction-streak',
  'quota-notice',
] as const;
export type MutableSuggestion = (typeof MUTABLE_SUGGESTIONS)[number];

/** Só ids conhecidos, sem repetir. */
export const sanitizeMutedSuggestions = (input: readonly unknown[]): MutableSuggestion[] =>
  MUTABLE_SUGGESTIONS.filter((id) => input.includes(id));

export const isMuted = (
  settings: { mutedSuggestions?: readonly string[] } | null | undefined,
  id: MutableSuggestion,
): boolean => settings?.mutedSuggestions?.includes(id) === true;
