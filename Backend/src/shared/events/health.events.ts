import { DomainEvent } from './domain-event';

export type HealthPlanActionKind =
  'meal_plan' | 'batch_prep' | 'weekly_review' | 'planned_workout' | 'planned_rest_day';

export interface HealthMealCompletedPayload {
  date: string;
  slotId: string;
  fromPlannedSlot: boolean;
}

export interface HealthPlanActionPayload {
  action: HealthPlanActionKind;
  refId: string;
  date: string;
  label: string;
  /** Custo estimado de Energia do dia para sessões de treino (Fase 19, item 29). */
  energyCost?: number;
}

/**
 * `health.meal_completed`: refeição planejada concluída (Fase 19, item 31).
 * Alimenta o pilar Alimentação da Durabilidade pela regularidade, nunca por quantidade de calorias.
 */
export class HealthMealCompletedEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly meal: HealthMealCompletedPayload,
  ) {
    super(userId);
  }
}

/**
 * `health.plan_action`: ação ética de saúde conforme o plano (Fase 19, itens 29, 32 e 33).
 * XP apenas por planejar, preparar, treinar conforme o plano ou cumprir descanso planejado.
 * Nunca premia comer menos, treinar além ou perder peso; nunca tira HP nem quebra sequência.
 */
export class HealthPlanActionEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly planAction: HealthPlanActionPayload,
  ) {
    super(userId);
  }
}
