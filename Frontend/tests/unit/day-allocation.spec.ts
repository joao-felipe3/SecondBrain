import { describe, expect, it } from 'vitest';
import {
  allocateDay,
  chipOf,
  chipsFrom,
  clock,
  fitsWindow,
  overcommitOf,
  plannedMinutes,
  usedMinutes,
  type DayChip,
  type DayWindow,
} from '~/composables/utils/dayAllocation';

const win = (start: number, minutes: number, fit: DayWindow['fit'] = 'maker'): DayWindow => ({
  start,
  end: start + minutes,
  minutes,
  fit,
});
const chip = (id: string, minutes: number): DayChip => ({ id, name: id, minutes });

describe('chips', () => {
  it('o tempo da missão são os pomodoros que faltam vezes 30 min (no mínimo um)', () => {
    expect(chipOf({ _id: 'a', name: 'A', pomodorosPlanned: 4, pomodorosDid: 1 }).minutes).toBe(90);
    expect(chipOf({ _id: 'b', name: 'B' }).minutes).toBe(30);
  });
  it('junta listas sem repetir e na ordem da primeira', () => {
    const list = chipsFrom(
      [
        { _id: 'a', name: 'A' },
        { _id: 'b', name: 'B' },
      ],
      [
        { _id: 'a', name: 'A' },
        { id: 'c', name: 'C' },
      ],
    );
    expect(list.map((c) => c.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('fitsWindow', () => {
  const windows = [win(540, 120), win(720, 20, 'manager'), win(780, 40, 'manager')];
  it('missão longa nunca entra em janela curta (manager), mesmo que sobre tempo', () => {
    expect(fitsWindow(windows, 2, chip('longa', 60), {}, [chip('longa', 60)])).toBe(false);
  });
  it('missão de um pomodoro entra em janela curta se couber', () => {
    expect(fitsWindow(windows, 2, chip('curta', 30), {}, [chip('curta', 30)])).toBe(true);
    expect(fitsWindow(windows, 1, chip('curta', 30), {}, [chip('curta', 30)])).toBe(false); // janela de 20 min
  });
  it('soma o que já está na janela', () => {
    const a = chip('a', 90);
    const b = chip('b', 60);
    expect(fitsWindow(windows, 0, b, { a: 0 }, [a, b])).toBe(false);
    expect(fitsWindow(windows, 0, a, { a: 0 }, [a, b])).toBe(true); // reposicionar a mesma não conta em dobro
  });
  it('janela que não existe não serve', () => {
    expect(fitsWindow(windows, 9, chip('a', 30), {}, [])).toBe(false);
  });
});

describe('allocateDay', () => {
  const windows = [win(540, 120), win(780, 60)];
  it('põe cada missão na primeira janela em que cabe, na ordem do plano', () => {
    const chips = [chip('a', 90), chip('b', 60), chip('c', 30)];
    const { assignments, unplaced } = allocateDay(windows, chips, 180);
    expect(assignments).toEqual({ a: 0, b: 1, c: 0 });
    expect(unplaced).toEqual([]);
  });
  it('não passa da capacidade do dia (livre menos a folga): o resto fica na bandeja', () => {
    const chips = [chip('a', 90), chip('b', 60), chip('c', 30)];
    const { assignments, unplaced } = allocateDay(windows, chips, 150);
    expect(Object.keys(assignments)).toEqual(['a', 'b']);
    expect(unplaced).toEqual(['c']);
  });
  it('o que não cabe em janela nenhuma fica de fora, sem erro', () => {
    expect(allocateDay(windows, [chip('enorme', 300)], 600).unplaced).toEqual(['enorme']);
    expect(allocateDay([], [chip('a', 30)], 600).unplaced).toEqual(['a']);
  });
  it('respeita o que foi posto à mão e conta no total', () => {
    const chips = [chip('a', 90), chip('b', 60)];
    const { assignments } = allocateDay(windows, chips, 150, { b: 0 });
    expect(assignments.b).toBe(0);
    expect(assignments.a).toBeUndefined(); // 60 já postos + 90 = 150: cabe na capacidade, mas a janela 0 (120) só tem 60 livres e a 1 tem 60
    expect(plannedMinutes(assignments, chips)).toBe(60);
  });
  it('ignora posição manual de janela que sumiu', () => {
    const { assignments } = allocateDay(windows, [chip('a', 30)], 100, { a: 7 });
    expect(assignments.a).toBe(0);
  });
  it('usedMinutes soma por janela', () => {
    expect(usedMinutes(0, { a: 0, b: 1, c: 0 }, [chip('a', 30), chip('b', 60), chip('c', 30)])).toBe(60);
  });
});

describe('overcommitOf', () => {
  it('folgado até 80%, apertado até 100%, estourou acima', () => {
    expect(overcommitOf(80, 100).state).toBe('comfortable');
    expect(overcommitOf(81, 100).state).toBe('tight');
    expect(overcommitOf(100, 100).state).toBe('tight');
    expect(overcommitOf(101, 100)).toMatchObject({ state: 'over', overflowMinutes: 1 });
  });
  it('sem tempo livre: vazio é folgado; qualquer plano estoura', () => {
    expect(overcommitOf(0, 0).state).toBe('comfortable');
    expect(overcommitOf(30, 0).state).toBe('over');
  });
});

describe('clock', () => {
  it('formata minutos como hora e volta ao começo depois da meia-noite', () => {
    expect(clock(525)).toBe('08:45');
    expect(clock(1500)).toBe('01:00');
  });
});

describe('janela curta (25 a 29 min)', () => {
  const chip = (id: string, minutes: number): DayChip => ({ id, name: id, minutes });
  const at = (minutes: number): DayWindow[] => [{ start: 0, end: minutes, minutes, fit: 'manager' }];

  it('recebe uma missão de um pomodoro, e só uma', () => {
    const chips = [chip('a', 30), chip('b', 30)];
    expect(allocateDay(at(25), chips, 300).assignments).toEqual({ a: 0 });
    expect(allocateDay(at(24), chips, 300).assignments).toEqual({});
  });
});
