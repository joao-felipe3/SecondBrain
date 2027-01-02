import { describe, expect, it } from 'vitest';
import {
  careStatus,
  contactEvery,
  datesStatus,
  giftsStatus,
  initialOf,
  journalStatus,
  nearDay,
  nextReminder,
  placesFor,
  topicsStatus,
} from '~/features/relationships/phoneRoom';

const DAY = '2026-05-13'; // quarta-feira
const thread = (over: object) =>
  ({
    id: 't',
    status: 'open',
    kind: 'event',
    title: 'Prova',
    remindAt: null,
    targetDate: null,
    ...over,
  }) as never;

describe('Quarto no celular: regras', () => {
  it('diz o dia como se fala', () => {
    expect(
      ['2026-05-12', DAY, '2026-05-14', '2026-05-16', '2026-05-20'].map((d) => nearDay(d, DAY)),
    ).toEqual(['ontem', 'hoje', 'amanhã', 'sábado', 'em 20/05']);
  });

  it('mostra o assunto mais antigo que está na hora e só deixa dar baixa nele', () => {
    const late = thread({ id: 'a', remindAt: '2026-05-12', targetDate: '2026-05-11' });
    const now = thread({ id: 'b', remindAt: DAY, targetDate: '2026-05-12' });
    const done = thread({ id: 'c', remindAt: '2026-05-01', status: 'followed_up' });
    expect(nextReminder([now, done, late], DAY)?.id).toBe('a');
    expect(nextReminder([now], DAY)).toMatchObject({
      line: 'Pergunte como foi · foi ontem',
      done: 'Perguntei',
    });
    const future = thread({ remindAt: '2026-05-16', targetDate: '2026-05-15' });
    expect(nextReminder([future], DAY)).toMatchObject({
      line: 'Lembrete sábado · vai ser sexta',
      done: null,
    });
    expect(nextReminder([thread({})], DAY)).toBeNull();
  });

  it('resume cada lugar e destaca o que é para hoje', () => {
    expect(topicsStatus([thread({ remindAt: DAY })], [], DAY)).toEqual({
      text: '1 em aberto',
      hot: true,
    });
    expect(topicsStatus([], [{ inInbox: true }, { inInbox: false }] as never, DAY).text).toBe(
      '1 a organizar',
    );
    const care = (scheduledDate: string) =>
      [{ kind: 'discreet_help', status: 'planned', scheduledDate }] as never;
    expect(careStatus(care(DAY), DAY).text).toBe('ajuda para hoje');
    expect(careStatus(care('2026-05-12'), DAY).text).toBe('ajudou ontem?');
    expect(careStatus(care('2026-05-20'), DAY)).toEqual({ text: '1 marcado' });
    const dates = [
      { schedule: { nextOccurrence: '2026-08-01' } },
      { schedule: { nextOccurrence: '2026-06-18' } },
    ] as never;
    expect(giftsStatus(dates, [], DAY)).toEqual({ text: 'data em 18/06', hot: false });
    const gift = [{ status: 'idea', buyByDate: null, timeline: { buyByDate: DAY } }] as never;
    expect(giftsStatus(dates, gift, DAY)).toEqual({ text: 'hora de comprar', hot: true });
    const blocks = [
      { status: 'scheduled', date: '2026-05-16', startMinute: 1140 },
      { status: 'cancelled', date: DAY, startMinute: 60 },
    ] as never;
    expect(datesStatus(blocks, 3, DAY)).toEqual({ text: 'sábado às 19h', hot: false });
    expect(datesStatus([], 3, DAY).text).toBe('3 ideias');
    expect(journalStatus(['2026-05-01', '2026-05-12'], DAY).text).toBe('último ontem');
  });

  it('mostra a inicial, limita o intervalo e dá à família só os lugares dela', () => {
    expect(initialOf(' ângela')).toBe('Â');
    expect(['21', '2', '366', '', '4,5'].map(contactEvery)).toEqual([21, null, null, null, null]);
    expect(placesFor('family')).toEqual(['capture', 'map', 'gifts']);
    expect(placesFor('partner')).toHaveLength(6);
  });
});
