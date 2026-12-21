import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { Vital, VitalOrigin } from '../rules/vitals';
import { VitalEvent } from '../schemas/vital-event.schema';

export interface VitalChange extends VitalOrigin {
  userId: string;
  vital: Vital;
  delta: number;
  value: number;
  occurredAt?: Date;
}

const DUPLICATE_KEY = 11000;

/** Registro das mudanças de Energia e Sanidade: a base do "por que mudou" e da penalidade única (ADR-023). */
@Injectable()
export class VitalLogService {
  constructor(@InjectModel(VitalEvent.name) private readonly events: Model<VitalEvent>) {}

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
}
