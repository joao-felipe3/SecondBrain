import { dayBounds, isTimed, pausesOf } from '@src/journal/rules/journal.util';

describe('diário de treino: regras', () => {
  it('o dia local começa na meia-noite de quem usa', () => {
    const { start, end } = dayBounds('2026-12-17', '2026-12-23', 180);
    expect(start.toISOString()).toBe('2026-12-17T03:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-24T03:00:00.000Z');
  });

  it('pausa é o intervalo de 5 min ou mais no mesmo dia', () => {
    const at = (time: string) => new Date(`2026-12-23T${time}:00.000Z`);
    const session = (from: string, to: string, day = 'hoje') => ({
      day,
      startedAt: at(from),
      endedAt: at(to),
    });
    expect(
      pausesOf([
        session('09:00', '09:25'),
        session('09:28', '09:53'),
        session('10:13', '10:38'),
        session('15:00', '15:25', 'outro'),
      ]),
    ).toEqual({ count: 1, minutes: 20 });
    expect(pausesOf([])).toEqual({ count: 0, minutes: 0 });
  });

  it('só o que o relógio mediu é cronometrado', () => {
    expect([isTimed('focus'), isTimed('maker'), isTimed('tracked')]).toEqual([true, true, false]);
  });
});
