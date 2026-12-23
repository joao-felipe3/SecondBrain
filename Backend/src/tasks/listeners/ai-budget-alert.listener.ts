import { Injectable } from '@nestjs/common';
import { type AiBudgetReachedEvent, DomainEvents, OnDomainEvent } from '../../shared/events';
import { AlertsService } from '../services/monitoring';

/** Avisa no painel de alertas que a IA paga parou por hoje. O evento já sai no máximo uma vez por dia. */
@Injectable()
export class AiBudgetAlertListener {
  constructor(private readonly alerts: AlertsService) {}

  @OnDomainEvent(DomainEvents.AiBudgetReached)
  async onBudgetReached(event: AiBudgetReachedEvent): Promise<void> {
    const limit = event.limitUsd.toFixed(2).replace('.', ',');
    await this.alerts.createAlert({
      userId: event.userId,
      type: 'info',
      message: `O limite de gasto com IA de hoje (US$ ${limit}) foi atingido.`,
      recommendation:
        'O app continua com o modelo grátis e as regras locais. A IA paga volta amanhã, sem você precisar fazer nada.',
    });
  }
}
