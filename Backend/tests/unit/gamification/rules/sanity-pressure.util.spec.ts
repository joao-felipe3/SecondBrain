import {
  focusStretch,
  longFocusSteps,
  pressureSummary,
  stressPeriod,
} from '@src/gamification/rules/sanity-pressure.util';

const T0 = Date.UTC(2026, 11, 21, 12, 0);
const at = (minute: number) => new Date(T0 + minute * 60_000);
/** Sessão de `from` a `to`, em minutos; `active` é quanto o relógio de fato correu. */
const span = (from: number, to: number, active = to - from, kind = 'focus') => ({
  kind,
  startedAt: at(from),
  endedAt: at(to),
  actualSeconds: active * 60,
});

describe('Pressão sobre a Sanidade: regras puras', () => {
  it('soma as sessões seguidas e recomeça depois de uma pausa', () => {
    expect(focusStretch([])).toBeNull();
    expect(focusStretch([span(26, 51), span(0, 25)])).toEqual({
      startedAt: at(0),
      minutesBefore: 25,
      minutes: 50,
    });
    // 3 min exatos já são pausa
    expect(focusStretch([span(0, 25), span(28, 53)])).toMatchObject({ startedAt: at(28), minutes: 25 });
  });

  it('a sessão gravada duas vezes conta uma', () => {
    expect(focusStretch([span(0, 50), span(0, 50)])?.minutes).toBe(50);
  });

  it('relógio parado no meio de uma sessão vale como pausa', () => {
    expect(focusStretch([span(0, 60), span(60, 100, 30)])).toBeNull();
    expect(focusStretch([span(0, 60), span(60, 100, 30), span(100, 125)])?.minutes).toBe(25);
  });

  it('cobra ao passar do limite e a cada 30 min, até 3 etapas', () => {
    expect([0, 90, 91, 120, 121, 151, 400].map((m) => longFocusSteps(m, 90))).toEqual([
      0, 0, 1, 1, 2, 3, 3,
    ]);
  });

  it('o período do estresse segue a hora local', () => {
    // 01h UTC ainda é 22h do dia anterior no Brasil
    expect(stressPeriod(new Date('2026-12-21T01:00:00Z'), 180)).toEqual({
      key: '2026-12-20:3',
      nextHour: 0,
    });
    expect(stressPeriod(new Date('2026-12-21T15:00:00Z'), 180)).toEqual({
      key: '2026-12-21:2',
      nextHour: 18,
    });
  });

  it('resume as perdas por causa e ignora os ganhos', () => {
    expect(
      pressureSummary([
        { cause: 'interruption', delta: -8 },
        { cause: 'focus', delta: 2 },
        { cause: 'deadline', delta: -15 },
        { cause: 'interruption', delta: -4 },
      ]),
    ).toEqual([
      { cause: 'deadline', count: 1, delta: -15 },
      { cause: 'interruption', count: 2, delta: -12 },
    ]);
  });
});
