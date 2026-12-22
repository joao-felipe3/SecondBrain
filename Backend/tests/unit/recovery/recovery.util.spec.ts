import { questFinished, rewardWindow } from '@src/recovery/recovery.util';
import { focusStretches, learnRhythm, type RhythmSession } from '@src/recovery/ultradian.util';

const BASE = Date.UTC(2026, 11, 1, 12);
const MIN = 60_000;
/** Sessão que começa `from` minutos depois da base e dura `minutes`. */
const session = (from: number, minutes: number, extra: Partial<RhythmSession> = {}): RhythmSession => ({
  kind: 'focus',
  startedAt: new Date(BASE + from * MIN),
  endedAt: new Date(BASE + (from + minutes) * MIN),
  actualSeconds: minutes * 60,
  completed: true,
  ...extra,
});

describe('sequências de foco', () => {
  it('junta sessões coladas e separa por uma pausa de 3 min', () => {
    const list = focusStretches([session(52, 25), session(0, 25), session(26, 25), session(90, 60)]);
    expect(list.map((s) => s.minutes)).toEqual([75, 60]);
    expect(list.every((s) => s.strainedAt === null)).toBe(true);
  });

  it('ignora pausas, repetidas e a sessão com o relógio parado no meio', () => {
    const stopped = session(100, 60, { actualSeconds: 50 * 60 });
    const rest = session(200, 5, { kind: 'short-break' });
    expect(focusStretches([session(0, 50), session(0, 50), stopped, rest])).toHaveLength(1);
  });

  it('marca o minuto da primeira interrupção ou da parada por cansaço', () => {
    const interruptions = [{ at: new Date(BASE + 65 * MIN) }];
    expect(
      focusStretches([session(0, 25), session(25, 90, { kind: 'maker', interruptions })])[0],
    ).toMatchObject({ minutes: 115, strainedAt: 65 });
    expect(focusStretches([session(0, 70, { completed: false })])[0].strainedAt).toBe(70);
  });
});

describe('ritmo aprendido', () => {
  const many = (count: number, minutes: number, extra: Partial<RhythmSession> = {}) =>
    focusStretches(Array.from({ length: count }, (_, i) => session(i * 1440, minutes, extra)));

  it('com menos de 10 sequências longas vale o padrão de 80', () => {
    expect(learnRhythm(many(9, 70), [])).toEqual({ minutes: 80, source: 'default', samples: 9 });
    expect(learnRhythm(many(30, 25), [])).toMatchObject({ source: 'default', samples: 0 });
  });

  it('aprende a mediana, sempre entre 60 e 90', () => {
    expect(learnRhythm(many(10, 72), [])).toEqual({ minutes: 70, source: 'learned', samples: 10 });
    expect(learnRhythm(many(10, 48), []).minutes).toBe(60);
    expect(learnRhythm(many(10, 120), []).minutes).toBe(90);
  });

  it('os sinais de cansaço pesam mais, inclusive o estresse alto logo depois', () => {
    const calm = many(6, 90);
    const tired = focusStretches(Array.from({ length: 5 }, (_, i) => session((i + 10) * 1440, 65)));
    const all = [...calm, ...tired];
    expect(learnRhythm(all, []).minutes).toBe(90);
    const stress = tired.map((s) => new Date(s.endedAt.getTime() + 30 * MIN));
    expect(learnRhythm(all, stress).minutes).toBe(65);
    const late = tired.map((s) => new Date(s.endedAt.getTime() + 180 * MIN));
    expect(learnRhythm(all, late).minutes).toBe(90);
  });
});

describe('prêmios da recuperação', () => {
  const now = new Date(BASE);
  it('três por dia, com uma hora entre eles', () => {
    expect(rewardWindow(null, '2026-12-01', now)).toEqual({ left: 3, nextAt: null });
    const recent = { day: '2026-12-01', count: 1, lastAt: new Date(BASE - 20 * MIN).toISOString() };
    expect(rewardWindow(recent, '2026-12-01', now)).toEqual({
      left: 2,
      nextAt: new Date(BASE + 40 * MIN).toISOString(),
    });
    const done = { ...recent, count: 3 };
    expect(rewardWindow(done, '2026-12-01', now)).toEqual({ left: 0, nextAt: null });
    expect(rewardWindow(done, '2026-12-02', now).left).toBe(3);
  });

  it('a quest só termina com o tempo cumprido', () => {
    expect(questFinished('sigh', 60)).toBe(false);
    expect(questFinished('sigh', 119)).toBe(true);
    expect(questFinished('walk', 500)).toBe(false);
  });
});
