import {
  energyOf,
  heatOf,
  lengthsOf,
  troublesOf,
  type FocusSession,
} from '@src/evolution/rules/focus.util';

const session = (extra: Partial<FocusSession> = {}): FocusSession => ({
  plannedSeconds: 1500,
  actualSeconds: 1500,
  completed: true,
  startedAt: new Date('2026-12-14T12:00:00.000Z'),
  ...extra,
});

describe('regras da aba Foco', () => {
  it('soma as anotações do Bloco Maker com os motivos de troca, e separa o que o Guardião viu', () => {
    const troubles = troublesOf([
      session({
        interruptions: [
          { reason: 'person', source: 'manual' },
          { reason: 'notification' },
          { reason: 'other', source: 'os-guardian' },
        ],
      }),
      session({ switchReason: 'external-interruption' }),
      session({ switchReason: 'energy-dropped' }),
      session(),
    ]);
    expect(troubles[0]).toEqual({ reason: 'person', count: 2 });
    expect(new Set(troubles.map((t) => t.reason))).toEqual(
      new Set(['person', 'notification', 'screen', 'energy']),
    );
  });

  it('conta por faixa quem chegou ao fim, sem os toques sem querer', () => {
    const minutes = (planned: number, completed: boolean, actual = planned) =>
      session({ plannedSeconds: planned * 60, actualSeconds: Math.round(actual * 60), completed });
    expect(
      lengthsOf([
        minutes(20, true),
        minutes(25, true),
        minutes(25, false, 10),
        minutes(25, false, 0.5),
        minutes(90, false, 40),
      ]),
    ).toEqual([
      { upTo: 20, sessions: 1, finished: 1 },
      { upTo: 35, sessions: 2, finished: 1 },
      { upTo: 60, sessions: 0, finished: 0 },
      { upTo: null, sessions: 1, finished: 0 },
    ]);
  });

  it('divide entre as faixas o que passa da hora, no fuso da pessoa, e tira a média por semana', () => {
    // segunda, 8h30 às 9h30 em Brasília
    const spans = [{ startedAt: new Date('2026-12-14T11:30:00.000Z'), seconds: 3600 }];
    const heat = heatOf(spans, 2, 180);
    expect([heat[1][0], heat[2][0]]).toEqual([15, 15]);
    expect(heat.flat().reduce((a, b) => a + b, 0)).toBe(30);
    // domingo, 23h30, entra pela segunda de madrugada
    const night = heatOf([{ startedAt: new Date('2026-12-14T02:30:00.000Z'), seconds: 3600 }], 1, 180);
    expect([night[6][6], night[0][0]]).toEqual([30, 30]);
    expect(heatOf([], 0, 180).flat()).toHaveLength(49);
  });

  it('usa a média das respostas do dia, e um dia sem foco conta como zero', () => {
    const view = energyOf(
      [
        { dayKey: '2026-12-14', energy: 5 },
        { dayKey: '2026-12-14', energy: 4 },
        { dayKey: '2026-12-15', energy: 4 },
        { dayKey: '2026-12-16', energy: 2 },
      ],
      [session({ actualSeconds: 3600 }), session({ startedAt: new Date('2026-12-18T12:00:00.000Z') })],
      180,
    );
    expect(view).toEqual({
      days: 3,
      levels: [
        { level: 'high', days: 2, minutes: 30 },
        { level: 'medium', days: 0, minutes: 0 },
        { level: 'low', days: 1, minutes: 0 },
      ],
    });
  });
});
