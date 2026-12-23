import { coveredMinutes, occurrencesOf } from '@src/progress/rules/calendar.util';

const block = {
  id: 'b',
  name: 'Estudo',
  kind: 'other' as const,
  daysOfWeek: [2, 3],
  startMinute: 23 * 60,
  durationMinutes: 120,
  exceptions: ['2026-12-23'],
};

it('as vezes do bloco no fuso de quem usa, sem o dia pulado', () => {
  // 22/12/2026 é terça
  expect(occurrencesOf(block, '2026-12-21', 9, 180)).toEqual([
    {
      day: '2026-12-22',
      startedAt: new Date('2026-12-23T02:00:00.000Z'),
      endedAt: new Date('2026-12-23T04:00:00.000Z'),
    },
    {
      day: '2026-12-29',
      startedAt: new Date('2026-12-30T02:00:00.000Z'),
      endedAt: new Date('2026-12-30T04:00:00.000Z'),
    },
  ]);
});

it('o tempo coberto por duas fontes conta uma vez, e só dentro do horário', () => {
  const at = (minute: number) => new Date(minute * 60_000);
  const span = (from: number, to: number) => ({ startedAt: at(from), endedAt: at(to) });
  const range = span(60, 120);
  expect(coveredMinutes(range, [span(70, 90), span(0, 65), span(80, 100), span(75, 85)])).toBe(35);
  expect(coveredMinutes(range, [span(0, 60), span(120, 130)])).toBe(0);
  expect(coveredMinutes(range, [span(0, 500)])).toBe(60);
});
