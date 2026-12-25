import { nextDueOn, noticeOf, whenText } from '@src/due-items/due-item.util';

const item = (dueOn: string, everyMonths: number | null, dayOfMonth = Number(dueOn.slice(8))) => ({
  dueOn,
  everyMonths,
  dayOfMonth,
});

describe('nextDueOn', () => {
  it('sem repetição não há próximo', () => {
    expect(nextDueOn(item('2026-12-10', null), '2026-12-10')).toBeNull();
  });

  it('pagar adiantado ou no dia vai para o mês seguinte', () => {
    expect(nextDueOn(item('2027-01-10', 1), '2027-01-05')).toBe('2027-02-10');
    expect(nextDueOn(item('2027-01-10', 1), '2027-01-10')).toBe('2027-02-10');
  });

  it('atrasado pula os vencimentos que já passaram', () => {
    expect(nextDueOn(item('2026-09-10', 1), '2026-12-25')).toBe('2027-01-10');
  });

  it('o dia 31 volta a ser 31 depois de um mês curto', () => {
    expect(nextDueOn(item('2027-01-31', 1), '2027-01-31')).toBe('2027-02-28');
    expect(nextDueOn(item('2027-02-28', 1, 31), '2027-02-28')).toBe('2027-03-31');
  });

  it('por ano, 29 de fevereiro cai em 28 e volta no bissexto', () => {
    expect(nextDueOn(item('2028-02-29', 12), '2028-02-29')).toBe('2029-02-28');
    expect(nextDueOn(item('2031-02-28', 12, 29), '2031-02-28')).toBe('2032-02-29');
  });
});

describe('noticeOf', () => {
  const due = { dueOn: '2027-01-10', noticeDays: 7, noticed: null as string | null };

  it('avisa uma vez com a antecedência e outra no dia', () => {
    expect(noticeOf(due, '2027-01-02')).toBeNull();
    expect(noticeOf(due, '2027-01-03')).toBe('2027-01-10:ahead');
    expect(noticeOf({ ...due, noticed: '2027-01-10:ahead' }, '2027-01-09')).toBeNull();
    expect(noticeOf({ ...due, noticed: '2027-01-10:ahead' }, '2027-01-10')).toBe('2027-01-10:day');
  });

  it('depois do dia avisa só se o do dia não saiu', () => {
    expect(noticeOf({ ...due, noticed: '2027-01-10:ahead' }, '2027-01-12')).toBe('2027-01-10:day');
    expect(noticeOf({ ...due, noticed: '2027-01-10:day' }, '2027-01-12')).toBeNull();
  });

  it('sem antecedência, só no dia', () => {
    expect(noticeOf({ ...due, noticeDays: 0 }, '2027-01-09')).toBeNull();
    expect(noticeOf({ ...due, noticeDays: 0 }, '2027-01-10')).toBe('2027-01-10:day');
  });

  it('o aviso de um vencimento antigo não cala o do novo', () => {
    expect(noticeOf({ ...due, noticed: '2026-12-10:day' }, '2027-01-05')).toBe('2027-01-10:ahead');
  });
});

it('whenText fala como gente', () => {
  const of = (day: string) => whenText(day, '2027-01-10');
  expect(['2027-01-10', '2027-01-11', '2027-01-15', '2027-01-09', '2027-01-07'].map(of)).toEqual([
    'vence hoje',
    'vence amanhã',
    'vence em 5 dias',
    'venceu ontem',
    'venceu há 3 dias',
  ]);
});
