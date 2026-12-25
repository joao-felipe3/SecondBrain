import {
  ANCHOR_TUNING,
  anchoredTaskState,
  anchorOccurrences,
  canStackMore,
  comboActive,
  isLateTouch,
  minuteOfDay,
  substituteAnchor,
} from '@src/routine/anchor.util';
import type { RoutineBlockData } from '@src/routine/routine.util';

const WED = '2026-12-09';
const h = (hours: number, minutes = 0) => hours * 60 + minutes;
const at = (hours: number, minutes = 0) => new Date(Date.UTC(2026, 11, 9, hours, minutes));

const block = (over: Partial<RoutineBlockData>): RoutineBlockData => ({
  id: 'b',
  name: 'Bloco',
  kind: 'meal',
  daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
  startMinute: h(12),
  durationMinutes: 60,
  isAnchor: true,
  ...over,
});

const lunch = block({ id: 'lunch', name: 'Almoço', startMinute: h(12) });
const home = block({
  id: 'home',
  name: 'Chegar em casa',
  kind: 'commute',
  startMinute: h(18),
  durationMinutes: 30,
});

describe('anchorOccurrences', () => {
  it('lista só os blocos marcados como âncora, em ordem de hora', () => {
    const blocks = [
      home,
      lunch,
      block({ id: 'gym', name: 'Treino', isAnchor: false, startMinute: h(7) }),
    ];
    const list = anchorOccurrences(blocks, WED, [], h(6));
    expect(list.map((o) => o.blockId)).toEqual(['lunch', 'home']);
  });

  it('antes da hora é "upcoming", no horário é "due", depois sem toque é "unregistered"', () => {
    const status = (now: number) => anchorOccurrences([lunch], WED, [], now)[0].status;
    expect(status(h(11, 59))).toBe('upcoming');
    expect(status(h(12))).toBe('due');
    expect(status(h(12, 59))).toBe('due');
    expect(status(h(13))).toBe('unregistered');
  });

  it('com toque fica "done", mesmo depois do horário, e guarda o instante', () => {
    const list = anchorOccurrences([lunch], WED, [{ blockId: 'lunch', completedAt: at(15, 10) }], h(20));
    expect(list[0].status).toBe('done');
    expect(list[0].completedAt).toBe(at(15, 10).toISOString());
  });

  it('âncora avulsa tocada aparece como feita, na hora do toque', () => {
    const list = anchorOccurrences(
      [lunch],
      WED,
      [{ blockId: 'manual:cafe', completedAt: at(9, 30), label: 'Café com o time' }],
      h(10),
    );
    const manual = list.find((o) => o.blockId === 'manual:cafe')!;
    expect(manual).toMatchObject({
      name: 'Café com o time',
      kind: 'manual',
      status: 'done',
      start: h(9, 30),
    });
    expect(list[0].blockId).toBe('manual:cafe');
  });

  it('exceção do dia tira a âncora; bloco de outro dia da semana não entra', () => {
    expect(anchorOccurrences([{ ...lunch, exceptions: [WED] }], WED, [], 0)).toEqual([]);
    expect(anchorOccurrences([{ ...lunch, daysOfWeek: [1] }], WED, [], 0)).toEqual([]);
  });

  it('o fuso entra na conta do minuto do dia', () => {
    // 15:00 UTC em UTC-3 (offset 180) são 12:00 locais
    expect(minuteOfDay(at(15), WED, 180)).toBe(h(12));
    expect(minuteOfDay(at(15), WED, 0)).toBe(h(15));
  });
});

describe('comboActive (janela de 30 min)', () => {
  const done = at(12, 0);
  it('vale do toque até 30 min depois, inclusive', () => {
    expect(comboActive(done, at(12, 0))).toBe(true);
    expect(comboActive(done, at(12, 30))).toBe(true);
    expect(comboActive(done, at(12, 31))).toBe(false);
  });
  it('nunca vale antes do toque nem sem toque', () => {
    expect(comboActive(done, at(11, 59))).toBe(false);
    expect(comboActive(null, at(12, 10))).toBe(false);
  });
  it('a janela é configurável', () => {
    expect(comboActive(done, at(12, 45), 60)).toBe(true);
  });
});

describe('isLateTouch', () => {
  it('só passa a ser tarde mais de 30 min depois do fim do horário', () => {
    expect(isLateTouch(lunch, WED, h(11))).toBe(false);
    expect(isLateTouch(lunch, WED, h(13, 30))).toBe(false);
    expect(isLateTouch(lunch, WED, h(13, 31))).toBe(true);
    // marcada no dia seguinte
    expect(isLateTouch(lunch, WED, h(24 + 9))).toBe(true);
  });

  it('bloco que vira a noite conta até o fim dele; em dia sem o bloco, não há horário', () => {
    const night = block({ startMinute: h(23), durationMinutes: 120 });
    expect(isLateTouch(night, WED, h(25, 20))).toBe(false);
    expect(isLateTouch(night, WED, h(25, 40))).toBe(true);
    expect(isLateTouch(block({ daysOfWeek: [0] }), WED, h(20))).toBe(false);
  });
});

describe('anchoredTaskState', () => {
  const now = at(12, 10);
  it('espera enquanto a âncora não foi tocada', () => {
    const open = { completedAt: null, late: false };
    expect(anchoredTaskState({ status: 'upcoming', ...open }, now)).toBe('waiting');
    expect(anchoredTaskState({ status: 'due', ...open }, now)).toBe('waiting');
    expect(anchoredTaskState(undefined, now)).toBe('waiting');
  });
  it('fica pronta com a âncora tocada e a janela aberta', () => {
    const done = { status: 'done', completedAt: at(12, 0).toISOString() } as const;
    expect(anchoredTaskState({ ...done, late: false }, now)).toBe('ready');
    expect(anchoredTaskState({ ...done, late: true }, now)).toBe('window-lost');
  });
  it('perde a janela sem ser bloqueada nem punida: só deixa de ser "ready"', () => {
    const early = { status: 'done', completedAt: at(11, 0).toISOString(), late: false } as const;
    expect(anchoredTaskState(early, now)).toBe('window-lost');
    for (const status of ['unregistered', 'skipped'] as const) {
      expect(anchoredTaskState({ status, completedAt: null, late: false }, now)).toBe('anchor-missed');
    }
  });
});

describe('substituteAnchor (Q33)', () => {
  it('sugere a próxima âncora do dia quando a original ficou sem registro', () => {
    const list = anchorOccurrences([lunch, home], WED, [], h(14));
    const missed = list.find((o) => o.blockId === 'lunch')!;
    expect(substituteAnchor(missed, list)?.blockId).toBe('home');
  });
  it('não sugere nada se a âncora não está sem registro ou se não há outra pela frente', () => {
    const list = anchorOccurrences([lunch, home], WED, [], h(11));
    expect(substituteAnchor(list[0], list)).toBeNull();
    const late = anchorOccurrences([lunch, home], WED, [], h(20));
    expect(substituteAnchor(late[1], late)).toBeNull();
  });
});

describe('pilha', () => {
  it('cabem até 3 tarefas por âncora', () => {
    expect(ANCHOR_TUNING.stackMax).toBe(3);
    expect(canStackMore(2)).toBe(true);
    expect(canStackMore(3)).toBe(false);
  });
});
