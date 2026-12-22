import { Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { DomainEventBus, DomainEvents, VitalChangedEvent } from '../../shared/events';
import type { Vital, VitalOrigin } from '../rules/vitals';
import { VitalEvent } from '../schemas/vital-event.schema';

export interface VitalChange extends VitalOrigin {
  userId: string;
  vital: Vital;
  delta: number;
  value: number;
  occurredAt?: Date;
}

/** Só estes dois passam pelo registro (ADR-023). */
interface LoggedVital {
  vital: 'energy' | 'sanity';
}

const DUPLICATE_KEY = 11000;

/** Registro das mudanças de Energia e Sanidade: a base do "por que mudou" e da penalidade única (ADR-023). */
@Injectable()
export class VitalLogService {
  constructor(
    @InjectModel(VitalEvent.name) private readonly events: Model<VitalEvent>,
    @Optional() private readonly bus?: DomainEventBus,
  ) {}

  /** Avisa quem reage à mudança. Chame depois de gravar o valor novo: quem ouve lê o estado. */
  announce(change: Pick<VitalChange, 'userId' | 'delta' | 'value' | 'cause'> & LoggedVital): void {
    const { userId, vital, delta, value, cause } = change;
    this.bus?.publish(
      DomainEvents.VitalChanged,
      new VitalChangedEvent(userId, vital, delta, value, cause),
    );
  }

  /** Grava a mudança. Devolve `false` se a mesma causa já mexeu neste vital: quem chama não aplica de novo. */
  async record(change: VitalChange): Promise<boolean> {
    const { userId, vital, causeKey = null } = change;
    if (causeKey && (await this.events.exists({ userId, vital, causeKey }))) return false;
    try {
      await this.events.create({ ...change, causeKey, occurredAt: change.occurredAt ?? new Date() });
      return true;
    } catch (error) {
      if ((error as { code?: number })?.code === DUPLICATE_KEY) return false;
      throw error;
    }
  }

  /** Mudanças de um vital desde `from`, da mais antiga para a mais nova, e o valor que ele tinha antes disso. */
  async history(userId: string, vital: Vital, from: Date) {
    const base = { userId: String(userId), vital };
    const [events, before] = await Promise.all([
      this.events
        .find({ ...base, occurredAt: { $gte: from } })
        .sort({ occurredAt: 1, _id: 1 })
        .lean(),
      this.events
        .findOne({ ...base, occurredAt: { $lt: from } })
        .sort({ occurredAt: -1, _id: -1 })
        .lean(),
    ]);
    return { events, previous: before?.value ?? null };
  }
}
