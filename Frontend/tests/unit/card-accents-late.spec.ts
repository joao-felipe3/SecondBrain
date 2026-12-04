import { describe, expect, it } from 'vitest';
import { isTaskLate } from '~/features/tasks/composables/cardAccents';

const now = new Date(2026, 11, 3, 10, 0); // 3/12/2026, 10h local

describe('isTaskLate', () => {
  it('prazo do próprio dia não está atrasado, em qualquer forma de gravar', () => {
    expect(isTaskLate({ deadline: new Date(2026, 11, 3).toISOString() }, now)).toBe(false); // meia-noite local
    expect(isTaskLate({ deadline: '2026-12-03T00:00:00.000Z' }, now)).toBe(false); // meia-noite UTC (IA e ondas)
    expect(isTaskLate({ deadline: new Date(2026, 11, 3, 12).toISOString() }, now)).toBe(false); // meio-dia local
  });

  it('prazo de ontem está atrasado', () => {
    expect(isTaskLate({ deadline: new Date(2026, 11, 2, 12).toISOString() }, now)).toBe(true);
    expect(isTaskLate({ deadline: '2026-12-02T00:00:00.000Z' }, now)).toBe(true);
  });

  it('prazo futuro, sem prazo ou inválido não estão atrasados', () => {
    expect(isTaskLate({ deadline: '2026-12-04T00:00:00.000Z' }, now)).toBe(false);
    expect(isTaskLate({}, now)).toBe(false);
    expect(isTaskLate({ deadline: 'ontem' }, now)).toBe(false);
  });

  it('a marca `late` do servidor vale, mas concluída nunca está atrasada', () => {
    expect(isTaskLate({ late: true }, now)).toBe(true);
    expect(isTaskLate({ late: true, isConcluded: true }, now)).toBe(false);
    expect(isTaskLate({ deadline: '2026-11-01T12:00:00.000Z', status: 'done' }, now)).toBe(false);
  });
});
