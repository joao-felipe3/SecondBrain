import {
  energyEffect,
  trendDays,
  trendFromDeltas,
  trendFromPoints,
  vitalLevel,
} from '@src/gamification/rules/vitals-view.util';
import { energyDpsFactor, effectiveFlowThresholdMinutes } from '@src/combat/rules/combat-fsm.util';
import { VitalsService } from '@src/gamification/services/vitals.service';

const days = trendDays('2026-12-21');

describe('Painel dos vitais: regras puras', () => {
  it('a janela tem 7 dias e termina hoje', () => {
    expect(days).toHaveLength(7);
    expect([days[0], days[6]]).toEqual(['2026-12-15', '2026-12-21']);
  });

  it('dia parado repete o anterior e, antes do primeiro registro, o valor é desconhecido', () => {
    const points = [
      { day: '2026-12-17', value: 80 },
      { day: '2026-12-17', value: 70 },
      { day: '2026-12-20', value: 50 },
    ];
    expect(trendFromPoints(points, days, 55).map((p) => p.value)).toEqual([
      null,
      null,
      70,
      70,
      70,
      50,
      55,
    ]);
    expect(trendFromPoints(points, days, 55, 90)[0].value).toBe(90);
  });

  it('o HP volta do valor atual desfazendo as perdas, sem passar do máximo', () => {
    const entries = [
      { day: '2026-12-16', delta: -5 },
      { day: '2026-12-20', delta: -10 },
    ];
    expect(trendFromDeltas(entries, days, 85, 100).map((p) => p.value)).toEqual([
      100, 95, 95, 95, 95, 85, 85,
    ]);
    expect(trendFromDeltas(entries, days, 95, 100)[0].value).toBe(100);
  });

  it('as faixas mudam no corte exato', () => {
    expect([39, 40, 60].map((v) => vitalLevel('durability', v))).toEqual(['critical', 'low', 'ok']);
    expect([24, 25, 40].map((v) => vitalLevel('energy', v))).toEqual(['critical', 'low', 'ok']);
  });

  it('o texto do efeito da Energia diz o que o combate faz de verdade, em todos os níveis', () => {
    for (let energy = 0; energy <= 100; energy += 1) {
      const effect = energyEffect(energy);
      const damage = Math.round((energyDpsFactor(energy) - 1) * 100);
      const delay =
        effectiveFlowThresholdMinutes(undefined, energy) - effectiveFlowThresholdMinutes(undefined, 60);
      if (!damage) expect(effect).toBeNull();
      else if (damage > 0) expect(effect?.description).toContain(`+${damage}%`);
      else {
        expect(effect?.description).toContain(`−${-damage}%`);
        expect(effect?.description).toContain(`${delay} min`);
      }
    }
  });
});

describe('VitalsService.view', () => {
  const NOW = new Date('2026-12-21T15:00:00Z');
  const pillar = { value: 70, calibrating: true, daysWithData: 0 };

  function setup(durability: Record<string, unknown> = {}) {
    const history = jest.fn(async (_u: string, vital: string, from: Date) => ({
      from,
      previous: null,
      events:
        vital === 'sanity'
          ? [
              // 01h UTC do dia 21 ainda é dia 20 no Brasil
              {
                occurredAt: new Date('2026-12-21T01:00:00Z'),
                delta: -8,
                value: 92,
                cause: 'interruption',
                source: 'app',
              },
            ]
          : [],
    }));
    const service = new VitalsService(
      {
        snapshot: async () => ({
          status: 'active',
          hp: 85,
          maxHp: 100,
          energy: 60,
          sanity: 92,
          modifiers: [],
          class: { energyFallback: true },
          durability: {
            enabled: false,
            value: 70,
            damaged: false,
            bypassToday: false,
            pillars: { sleep: pillar, food: pillar, order: pillar },
            ...durability,
          },
        }),
      } as never,
      {
        getState: async () => ({ tzOffsetMinutes: 180 }),
        hpChanges: async () => [
          {
            dayKey: '2026-12-20',
            deltas: { hp: -5 },
            explanation: ['Prazo vencido'],
            occurredAt: NOW,
          },
        ],
      } as never,
      { history: async () => ({ trend: [], recent: [] }) } as never,
      { history } as never,
    );
    return { service, history };
  }

  it('devolve as quatro barras com tendência no dia local e o motivo de cada mudança', async () => {
    const { service, history } = setup();
    const view = await service.view('ana', {}, NOW);
    const [hp, energy, sanity, durability] = view.vitals;
    expect(view.vitals.map((v) => v.vital)).toEqual(['hp', 'energy', 'sanity', 'durability']);
    // a janela começa à meia-noite do Brasil
    expect(history.mock.calls[0][2].toISOString()).toBe('2026-12-15T03:00:00.000Z');
    expect(hp.trend.map((p) => p.value)).toEqual([90, 90, 90, 90, 90, 85, 85]);
    expect(hp.reasons[0]).toMatchObject({ delta: -5, label: 'Prazo vencido' });
    expect(energy).toMatchObject({ estimated: true, effect: null });
    expect(sanity.trend.map((p) => p.value)).toEqual([null, null, null, null, null, 92, 92]);
    expect(sanity.reasons[0]).toMatchObject({ delta: -8, label: 'Foco interrompido', source: 'app' });
    expect(durability.enabled).toBe(false);
  });

  it('a armadura avariada só aparece como efeito sem a dispensa do dia', async () => {
    const damaged = { enabled: true, value: 30, damaged: true };
    const durabilityOf = async (extra: object) =>
      (await setup({ ...damaged, ...extra }).service.view('ana', {}, NOW)).vitals[3];
    expect((await durabilityOf({})).effect?.name).toBe('Armadura avariada');
    expect((await durabilityOf({ bypassToday: true })).effect).toBeNull();
  });
});
