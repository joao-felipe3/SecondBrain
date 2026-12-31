// Tipos de intervenção num lugar só (ADR-023), para as Fases 13 e 14 não mexerem nas mesmas listas. O que a pessoa
// pode usar numa regra Se-Então (`RULE_*`) é um subconjunto do que o registro de intervenções aceita.

export const RULE_TRIGGER_TYPES = [
  'task-postponed',
  'time-of-day',
  'distraction-streak',
  'low-checkin',
  'focus-interrupted',
  // Fase 13 (Guardião): abriu uma fonte de dopamina; cota do dia perto do limite
  'dopamine-source',
  'dopamine-quota',
] as const;
export type IfThenTriggerType = (typeof RULE_TRIGGER_TYPES)[number];

export const RULE_ACTION_TYPES = [
  'suggest-5min-sprint',
  'gentle-nudge',
  'quick-checkin',
  'resume-mission',
  'suggest-decompose',
  'suggest-upkeep',
  'suggest-small-wins',
  'custom-message',
  // Fase 13, só com os gatilhos de dopamina
  'show-intention',
  'soft-block',
] as const;
export type IfThenActionType = (typeof RULE_ACTION_TYPES)[number];

export const isDopamineTrigger = (type: string): boolean =>
  type === 'dopamine-source' || type === 'dopamine-quota';

/** Mostrar a intenção no lugar do conteúdo só faz sentido quando há um conteúdo aberto. */
export const actionFitsTrigger = (trigger: IfThenTriggerType, action: IfThenActionType): boolean =>
  (action !== 'show-intention' && action !== 'soft-block') || isDopamineTrigger(trigger);

export const INTERVENTION_TRIGGER_TYPES = [
  ...RULE_TRIGGER_TYPES,
  // Fase 13: saída, emergência ou quebra de um contrato de foco
  'focus-contract',
  // Fase 14 (vitais): um vital ficou crítico; hora da pausa ultradiana
  'vital-critical',
  'ultradian-break',
] as const;
export type InterventionTriggerType = (typeof INTERVENTION_TRIGGER_TYPES)[number];

export const INTERVENTION_ACTION_TYPES = [
  ...RULE_ACTION_TYPES,
  // Fase 13: nunca vira ação de regra, porque o Carrasco é só opt-in (ADR-019)
  'hard-block',
  'contract-event',
  // Fase 14
  'suggest-break',
  'suggest-recovery',
] as const;
export type InterventionActionType = (typeof INTERVENTION_ACTION_TYPES)[number];

/** Quem criou a intervenção. */
export const INTERVENTION_ORIGINS = ['app', 'os-guardian', 'vitals'] as const;
export type InterventionOrigin = (typeof INTERVENTION_ORIGINS)[number];

/** `bypassed`: a pessoa escolheu "deixar passar", diferente de dispensar o aviso. */
export const INTERVENTION_STATUSES = [
  'pending',
  'snoozed',
  'dismissed',
  'accepted',
  'bypassed',
] as const;
export type InterventionStatus = (typeof INTERVENTION_STATUSES)[number];

/** Quando a escolha não vem de uma regra: a fase do cronômetro, o contrato, o horário reservado ou a escalada. */
export const COVER_PHASES = [
  'focus',
  'break',
  'contract',
  'protected',
  'escalation-warn',
  'escalation-soft',
  'escalation-hard',
] as const;
export type CoverPhase = (typeof COVER_PHASES)[number];

/** O que a pessoa pode escolher na tela da intenção, e o que fica registrado. */
export const GUARDIAN_CHOICES = ['back', 'snooze', 'pass', 'dismiss'] as const;
export type GuardianChoice = (typeof GUARDIAN_CHOICES)[number];
export const CHOICE_STATUS: Record<GuardianChoice, InterventionStatus> = {
  back: 'accepted',
  snooze: 'snoozed',
  pass: 'bypassed',
  dismiss: 'dismissed',
};

/** Quem mostra esta ação é o cliente do computador, na hora em que a fonte abre; no app, seria um aviso repetido. */
export const isShownByGuardian = (trigger: IfThenTriggerType, action: IfThenActionType): boolean =>
  trigger === 'dopamine-source' && (action === 'show-intention' || action === 'soft-block');

/** Bem-estar primeiro, depois o Guardião; os demais avisos valem 0 e seguem do mais novo para o mais antigo. */
const PRIORITY: Partial<Record<InterventionTriggerType, number>> = {
  'vital-critical': 40,
  'ultradian-break': 30,
  'dopamine-source': 20,
  'dopamine-quota': 10,
};

export const interventionPriority = (trigger: InterventionTriggerType): number => PRIORITY[trigger] ?? 0;

/** Ordena sem mudar a ordem de chegada entre avisos de mesma prioridade. */
export function byPriority<T extends { triggerType: InterventionTriggerType }>(
  items: readonly T[],
): T[] {
  return [...items].sort(
    (a, b) => interventionPriority(b.triggerType) - interventionPriority(a.triggerType),
  );
}

/** Avisos abertos que já dizem a mesma coisa: com um deles na tela, o da chave não é criado. */
const COVERED_BY: Partial<Record<InterventionTriggerType, readonly InterventionTriggerType[]>> = {
  'distraction-streak': ['dopamine-source'],
  'ultradian-break': ['vital-critical'],
};

/** Os gatilhos abertos que impedem criar este: ele mesmo e os que o cobrem. */
export const blockingTriggers = (trigger: InterventionTriggerType): InterventionTriggerType[] => [
  trigger,
  ...(COVERED_BY[trigger] ?? []),
];
