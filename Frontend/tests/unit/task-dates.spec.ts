import { describe, expect, it } from 'vitest';
import { dayKey, dayToDeadline } from '~/composables/utils/dayKeys';
import {
  daysUntilDue,
  dueMoment,
  dueWithin,
  isOverdue,
  isTaskDone,
  taskDayKey,
  windowEnd,
} from '~/composables/utils/taskDates';

// Prazo "como a tela grava": meio-dia local do dia escolhido
const at = (day: string) => ({ deadline: dayToDeadline(day) });
// Prazo "à meia-noite local" (o que o seletor do formulário cria)
const localMidnight = (y: number, m: number, d: number) => ({
  deadline: new Date(y, m - 1, d).toISOString(),
});
// Prazo "antigo": meia-noite UTC (IA e ondas)
const utcMidnight = (day: string) => ({ deadline: `${day}T00:00:00.000Z` });

describe('taskDayKey', () => {
  it('lê o dia local do prazo, qualquer que seja a forma de gravar', () => {
    expect(taskDayKey(at('2026-12-03'))).toBe('2026-12-03');
    expect(taskDayKey(localMidnight(2026, 12, 3))).toBe('2026-12-03');
    expect(taskDayKey(utcMidnight('2026-12-03'))).toBe('2026-12-03');
  });

  it('sem prazo, vazio ou inválido, devolve null', () => {
    expect(taskDayKey({})).toBeNull();
    expect(taskDayKey(null)).toBeNull();
    expect(taskDayKey({ deadline: '' })).toBeNull();
    expect(taskDayKey({ deadline: 'ontem' })).toBeNull();
  });
});

describe('dueMoment', () => {
  it('é o fim do dia local do prazo', () => {
    const moment = dueMoment(at('2026-12-31'))!;
    expect(dayKey(moment)).toBe('2026-12-31');
    expect([moment.getHours(), moment.getMinutes(), moment.getSeconds()]).toEqual([23, 59, 59]);
  });

  it('é nulo sem prazo', () => {
    expect(dueMoment({})).toBeNull();
  });
});

describe('daysUntilDue', () => {
  it('conta dias de calendário a partir de hoje', () => {
    expect(daysUntilDue(at('2026-12-03'), '2026-12-03')).toBe(0);
    expect(daysUntilDue(at('2026-12-04'), '2026-12-03')).toBe(1);
    expect(daysUntilDue(at('2026-12-02'), '2026-12-03')).toBe(-1);
    expect(daysUntilDue(at('2026-12-10'), '2026-12-03')).toBe(7);
  });

  it('atravessa virada de mês e de ano', () => {
    expect(daysUntilDue(at('2027-01-01'), '2026-12-31')).toBe(1);
    expect(daysUntilDue(at('2026-03-01'), '2026-02-28')).toBe(1);
    expect(daysUntilDue(at('2028-03-01'), '2028-02-28')).toBe(2); // 2028 é bissexto
  });

  it('prazo à meia-noite local ou em UTC conta como o dia escrito', () => {
    expect(daysUntilDue(localMidnight(2026, 12, 3), '2026-12-03')).toBe(0);
    expect(daysUntilDue(utcMidnight('2026-12-03'), '2026-12-03')).toBe(0);
  });

  it('é nulo sem prazo', () => {
    expect(daysUntilDue({}, '2026-12-03')).toBeNull();
  });
});

describe('isOverdue', () => {
  it('só atrasa depois do dia do prazo, nunca no próprio dia', () => {
    expect(isOverdue(at('2026-12-03'), '2026-12-03')).toBe(false);
    expect(isOverdue(at('2026-12-02'), '2026-12-03')).toBe(true);
    expect(isOverdue(at('2026-12-04'), '2026-12-03')).toBe(false);
  });

  it('um prazo em meia-noite UTC não atrasa no próprio dia (o bug de fuso)', () => {
    // 2026-12-03T00:00Z é 21h do dia 2 no Brasil; o dia do prazo continua sendo o 3
    expect(isOverdue(utcMidnight('2026-12-03'), '2026-12-03')).toBe(false);
    expect(isOverdue(utcMidnight('2026-12-03'), '2026-12-04')).toBe(true);
  });

  it('tarefa concluída nunca está atrasada', () => {
    expect(isOverdue({ ...at('2026-11-01'), isConcluded: true }, '2026-12-03')).toBe(false);
    expect(isOverdue({ ...at('2026-11-01'), status: 'done' }, '2026-12-03')).toBe(false);
  });

  it('sem prazo ou sem tarefa, não está atrasada', () => {
    expect(isOverdue({}, '2026-12-03')).toBe(false);
    expect(isOverdue(null, '2026-12-03')).toBe(false);
  });
});

describe('isTaskDone', () => {
  it('vale por isConcluded ou por status done', () => {
    expect(isTaskDone({ isConcluded: true })).toBe(true);
    expect(isTaskDone({ status: 'done' })).toBe(true);
    expect(isTaskDone({ status: 'doing' })).toBe(false);
    expect(isTaskDone(undefined)).toBe(false);
  });
});

describe('dueWithin e windowEnd', () => {
  it('a janela começa hoje e tem `days` dias', () => {
    expect(dueWithin(at('2026-12-03'), '2026-12-03', 1)).toBe(true);
    expect(dueWithin(at('2026-12-04'), '2026-12-03', 1)).toBe(false);
    expect(dueWithin(at('2026-12-09'), '2026-12-03', 7)).toBe(true);
    expect(dueWithin(at('2026-12-10'), '2026-12-03', 7)).toBe(false);
  });

  it('atrasadas e sem prazo ficam fora da janela', () => {
    expect(dueWithin(at('2026-12-02'), '2026-12-03', 7)).toBe(false);
    expect(dueWithin({}, '2026-12-03', 7)).toBe(false);
  });

  it('windowEnd é o último dia da janela', () => {
    expect(windowEnd('2026-12-03', 1)).toBe('2026-12-03');
    expect(windowEnd('2026-12-03', 7)).toBe('2026-12-09');
    expect(windowEnd('2026-12-28', 7)).toBe('2027-01-03');
    expect(windowEnd('2026-12-03', 0)).toBe('2026-12-03');
  });
});
