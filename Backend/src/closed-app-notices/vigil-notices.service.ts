import { Injectable, OnModuleInit } from '@nestjs/common';
import type { InterventionTriggerType } from '../monitoring/rules/intervention-types';
import type { InterventionLog } from '../monitoring/schemas/intervention-log.schema';
import { InterventionEngineService } from '../monitoring/services/intervention-engine.service';
import { PushService, mayArriveLater, type PushPayload } from '../notifications-push/push.service';
import { SettingsService } from '../settings/settings.service';
import { DomainEvents, OnDomainEvent, type InterventionOpenedEvent } from '../shared/events';
import { JobQueue } from '../shared/jobs/job-queue.service';
import { NoticeActionsService, type NoticeAbout } from './notice-actions.service';

export const VIGIL_JOB = 'vigil-notice';
/** Se o servidor estava desligado na hora, o aviso ainda serve por este tempo. */
const LATE_MS = 10 * 60_000;

/** O que só interessa enquanto acontece. Fora estes e os de hora escolhida, o aviso responde a um gesto feito no app. */
const HAPPENING_NOW: ReadonlySet<string> = new Set<InterventionTriggerType>([
  'distraction-streak',
  'dopamine-source',
  'dopamine-quota',
  'ultradian-break',
]);

/**
 * Leva para fora do app os avisos da Vigília e do Guardião (Fase 17, itens 16 e 30): a regra com hora, o adiamento que
 * venceu, a distração, a cota e a pausa do foco. O aviso é relido na entrega: respondido antes disso, ele não sai.
 */
@Injectable()
export class VigilNoticesService implements OnModuleInit {
  constructor(
    private readonly interventions: InterventionEngineService,
    private readonly settings: SettingsService,
    private readonly push: PushService,
    private readonly queue: JobQueue,
    private readonly actions: NoticeActionsService,
  ) {}

  onModuleInit(): void {
    this.queue.register(VIGIL_JOB, ({ userId, id, at, chosenTime }) =>
      this.deliver(String(userId), String(id), new Date(at as Date), chosenTime === true),
    );
  }

  @OnDomainEvent(DomainEvents.InterventionOpened)
  async onOpened(event: InterventionOpenedEvent): Promise<void> {
    const { eventId, occurredAt, userId, interventionId: id, triggerType, chosenAt } = event;
    if (!chosenAt && !HAPPENING_NOW.has(triggerType)) return;
    const payload = { userId, id, at: chosenAt ?? occurredAt, chosenTime: chosenAt !== null };
    await this.queue.add(VIGIL_JOB, eventId, payload);
    this.queue.wake();
  }

  async deliver(
    userId: string,
    id: string,
    at: Date,
    chosenTime: boolean,
    now: Date = new Date(),
  ): Promise<void> {
    if (now.getTime() - at.getTime() > LATE_MS) return;
    const item = await this.interventions.findOne(userId, id);
    // o da cota já nasce respondido: quem o mostra no computador é o Guardião
    if (!item || (item.status !== 'pending' && item.triggerType !== 'dopamine-quota')) return;
    if (!(await this.isWanted(userId, item.triggerType))) return;

    const payload = this.payloadOf(item);
    // o da cota já nasce respondido: não há o que responder
    if (item.status === 'pending') {
      const about = { subject: 'intervention' as const, refId: id };
      Object.assign(payload.data!, await this.buttonsOf(userId, item.triggerType, about, now));
    }
    const result = await this.push.sendPush(userId, payload, now, {
      chosenTime,
      urgent: true,
      ttlSeconds: (HAPPENING_NOW.has(item.triggerType) ? 10 : 60) * 60,
    });
    if (mayArriveLater(result)) throw new Error(`O aviso não saiu: ${result.reason}`);
  }

  /** A pausa do foco para o relógio, que vive no app: esse botão o abre. Os outros respondem por fora. */
  private async buttonsOf(
    userId: string,
    triggerType: InterventionTriggerType,
    about: NoticeAbout,
    now: Date,
  ) {
    const first =
      triggerType === 'ultradian-break'
        ? { action: 'pause', title: 'Pausar' }
        : { action: 'done', title: 'Concluí' };
    return {
      buttons: [first, { action: 'later', title: 'Mais 10 min' }],
      actionKey: await this.actions.issue(userId, about, now),
      at: now.getTime(),
    };
  }

  /** A pausa do foco vai com o fim dele, e não depende da Vigília. */
  private async isWanted(userId: string, triggerType: InterventionTriggerType): Promise<boolean> {
    const settings = await this.settings.getSettings(userId);
    if (triggerType === 'ultradian-break') return settings.notifySessionEnd !== false;
    return settings.notifyVigil !== false && settings.monitoringEnabled && !settings.monitoringPaused;
  }

  private payloadOf({ triggerType, ruleId, title, message, status }: InterventionLog): PushPayload {
    const isBreak = triggerType === 'ultradian-break';
    return {
      title,
      body: message,
      // o próximo do mesmo tipo troca o que ficou na tela do celular; cada regra com hora tem o seu
      tag: `vigil-${triggerType === 'time-of-day' ? ruleId : triggerType}`,
      renotify: true,
      data: { url: '/', stay: true, card: status === 'pending' && !isBreak },
      // o texto da regra foi escrito pela pessoa, e o da cota cita a categoria
      ...(isBreak
        ? {}
        : {
            discreet: {
              title: 'Vigília',
              body:
                triggerType === 'dopamine-quota' ? 'Aviso da cota de hoje.' : 'Toque para ver no app.',
            },
          }),
    };
  }
}
