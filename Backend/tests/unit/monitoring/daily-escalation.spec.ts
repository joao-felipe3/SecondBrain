import {
  countDailyHits,
  escalationLevelFor,
  localDayBounds,
} from '@src/monitoring/rules/daily-escalation.util';

describe('daily-escalation.util (Fase 13, item 15)', () => {
  it('sobe aviso -> bloqueio suave -> bloqueio duro e volta ao aviso com emergência', () => {
    expect(escalationLevelFor(0)).toBe('warn');
    expect(escalationLevelFor(1)).toBe('soft');
    expect(escalationLevelFor(2)).toBe('hard');
    expect(escalationLevelFor(5)).toBe('hard');
    expect(escalationLevelFor(5, true)).toBe('warn');
  });

  it('calcula a janela UTC exata de um dia local (ex.: Brasília UTC-3, offset +180)', () => {
    const { start, end } = localDayBounds('2026-12-28', 180);
    expect(start.toISOString()).toBe('2026-12-28T03:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-29T03:00:00.000Z');
  });

  it('conta só bypassed/snoozed do dia local por categoria e zera na virada do dia', () => {
    const tz = 180; // UTC-3
    const logs = [
      // 2026-12-27 23:30 local (dia anterior)
      {
        dopamineCategory: 'social' as const,
        status: 'bypassed',
        occurredAt: new Date('2026-12-28T02:30:00.000Z'),
      },
      // 2026-12-28 00:30 local (hoje)
      {
        dopamineCategory: 'social' as const,
        status: 'bypassed',
        occurredAt: new Date('2026-12-28T03:30:00.000Z'),
      },
      {
        dopamineCategory: 'social' as const,
        status: 'snoozed',
        occurredAt: new Date('2026-12-28T14:00:00.000Z'),
      },
      // accepted e dismissed não contam como reincidência
      {
        dopamineCategory: 'social' as const,
        status: 'accepted',
        occurredAt: new Date('2026-12-28T15:00:00.000Z'),
      },
      {
        dopamineCategory: 'games' as const,
        status: 'dismissed',
        occurredAt: new Date('2026-12-28T15:10:00.000Z'),
      },
      {
        dopamineCategory: 'news' as const,
        status: 'bypassed',
        occurredAt: new Date('2026-12-28T16:00:00.000Z'),
      },
      { dopamineCategory: null, status: 'bypassed', occurredAt: new Date('2026-12-28T17:00:00.000Z') },
    ];

    expect(countDailyHits(logs, '2026-12-28', tz)).toEqual({ social: 2, news: 1 });
    expect(countDailyHits(logs, '2026-12-29', tz)).toEqual({});
  });
});
