import { Injectable } from '@nestjs/common';
import type { DurabilityStateView } from './durability.service';
import type { Vital } from '../rules/vitals';
import type { Pillar } from '../rules/durability-rules.util';
import { criticalSanityModifier } from '../rules/day-energy.util';
import { localDayKey, noonOf, normalizeTzOffset } from '../rules/game-days.util';
import {
  CAUSE_LABELS,
  VITAL_REASONS_LIMIT,
  energyEffect,
  trendDays,
  trendFromDeltas,
  trendFromPoints,
  vitalLevel,
  type TrendPoint,
  type VitalEffect,
  type VitalLevel,
  type VitalReason,
} from '../rules/vitals-view.util';
import { pressureSummary } from '../rules/sanity-pressure.util';
import type { VitalEvent } from '../schemas/vital-event.schema';
import { CharacterService, type SnapshotOptions } from './character.service';
import { DurabilityService } from './durability.service';
import { GameLedgerService } from './game-ledger.service';
import { VitalLogService } from './vital-log.service';

export interface VitalView {
  vital: Vital;
  enabled: boolean;
  value: number;
  max: number;
  level: VitalLevel;
  /** Sem leitura de verdade ainda: o valor é o neutro de partida. */
  estimated: boolean;
  effect: VitalEffect | null;
  trend: TrendPoint[];
  reasons: VitalReason[];
}

const PILLAR_LABELS: Record<Pillar, string> = { sleep: 'Sono', food: 'Alimentação', order: 'Ordem' };

/** Junta os quatro vitais numa leitura só (Fase 14, item 5). Só lê: quem muda cada barra é o serviço dela. */
@Injectable()
export class VitalsService {
  constructor(
    private readonly character: CharacterService,
    private readonly ledger: GameLedgerService,
    private readonly durability: DurabilityService,
    private readonly vitals: VitalLogService,
  ) {}

  async view(userId: string, options: SnapshotOptions = {}, now: Date = new Date()) {
    // o snapshot guarda o fuso e acerta o HP dos dias fechados: tem de vir antes das leituras
    const snap = await this.character.snapshot(userId, options, now);
    const state = await this.ledger.getState(userId);
    const tz = normalizeTzOffset(state.tzOffsetMinutes);
    const today = localDayKey(now, tz);
    const days = trendDays(today);
    // começo do primeiro dia da janela, no fuso da pessoa
    const from = new Date(noonOf(days[0]).getTime() - 12 * 3_600_000 + tz * 60_000);

    const [hpEntries, energyLog, sanityLog, signals] = await Promise.all([
      this.ledger.hpChanges(userId, days[0]),
      this.vitals.history(userId, 'energy', from),
      this.vitals.history(userId, 'sanity', from),
      this.durability.history(userId, days),
    ]);

    const dayOf = (at: Date) => localDayKey(at, tz);
    const logged = (vital: 'energy' | 'sanity', log: typeof energyLog, value: number) => ({
      trend: trendFromPoints(
        log.events.map((e) => ({ day: dayOf(e.occurredAt), value: e.value })),
        days,
        value,
        log.previous,
      ),
      reasons: log.events.slice(-VITAL_REASONS_LIMIT).reverse().map(reasonOf),
      vital,
      enabled: true,
      value,
      max: 100,
      level: vitalLevel(vital, value),
    });

    const durability = snap.durability as DurabilityStateView;
    const energy = snap.energy ?? 0;
    const reading = (snap.class ?? {}) as { energyFallback?: boolean; energySpent?: number };
    const views: VitalView[] = [
      {
        vital: 'hp',
        enabled: true,
        value: snap.hp,
        max: snap.maxHp,
        level: vitalLevel('hp', (snap.hp / snap.maxHp) * 100),
        estimated: false,
        effect: snap.modifiers.includes(criticalSanityModifier.id)
          ? {
              kind: 'debuff',
              name: 'Mente no limite',
              description: 'Com a Sanidade crítica, cada missão devolve menos vida.',
            }
          : null,
        trend: trendFromDeltas(
          hpEntries.map((e) => ({ day: e.dayKey, delta: e.deltas.hp })),
          days,
          snap.hp,
          snap.maxHp,
        ),
        reasons: hpEntries
          .slice(-VITAL_REASONS_LIMIT)
          .reverse()
          .map((e) => ({
            at: new Date(e.occurredAt).toISOString(),
            delta: e.deltas.hp,
            label: e.explanation?.join(' · ') || 'Mudança de vida',
            source: 'app',
          })),
      },
      {
        ...logged('energy', energyLog, energy),
        estimated: reading.energyFallback === true && !reading.energySpent,
        effect: energyEffect(energy),
      },
      { ...logged('sanity', sanityLog, snap.sanity ?? 100), estimated: false, effect: null },
      {
        vital: 'durability',
        enabled: durability.enabled,
        value: durability.value,
        max: 100,
        level: vitalLevel('durability', durability.value),
        estimated: Object.values(durability.pillars).every((p) => p.calibrating),
        effect:
          durability.damaged && !durability.bypassToday
            ? {
                kind: 'debuff',
                name: 'Armadura avariada',
                description: 'Missões profundas rendem metade do XP.',
              }
            : null,
        trend: signals.trend,
        reasons: signals.recent.slice(0, VITAL_REASONS_LIMIT).map((s) => ({
          at: noonOf(s.day).toISOString(),
          delta: null,
          label: `${PILLAR_LABELS[s.pillar]}: ${s.value}`,
          source: s.source ?? 'manual',
        })),
      },
    ];
    // o que já foi cobrado, por causa: prazos e interrupções só são lidos aqui (ADR-023)
    const pressure = pressureSummary(sanityLog.events).map((item) => ({
      ...item,
      label: CAUSE_LABELS[item.cause],
    }));
    return { status: snap.status, today, vitals: views, pressure };
  }
}

function reasonOf(e: Pick<VitalEvent, 'occurredAt' | 'delta' | 'cause' | 'source'>): VitalReason {
  return {
    at: new Date(e.occurredAt).toISOString(),
    delta: e.delta,
    label: CAUSE_LABELS[e.cause],
    source: e.source,
  };
}
