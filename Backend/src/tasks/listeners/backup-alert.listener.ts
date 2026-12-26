import { Injectable } from '@nestjs/common';
import { type BackupFailedEvent, DomainEvents, OnDomainEvent } from '../../shared/events';
import { AlertsService } from '../services/monitoring';

/** Avisa no painel de alertas que a cópia de segurança parou de sair. O evento já sai no máximo uma vez por dia. */
@Injectable()
export class BackupAlertListener {
  constructor(private readonly alerts: AlertsService) {}

  @OnDomainEvent(DomainEvents.BackupFailed)
  async onBackupFailed(event: BackupFailedEvent): Promise<void> {
    await this.alerts.createAlert({
      userId: event.userId,
      type: 'warning',
      message: 'A cópia de segurança dos seus dados não está saindo.',
      recommendation:
        'Confira se a pasta das cópias existe e tem espaço. O app continua tentando sozinho, e as cópias antigas estão guardadas.',
    });
  }
}
