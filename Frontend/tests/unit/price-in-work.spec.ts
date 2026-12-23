import { describe, expect, it } from 'vitest';
import { priceInWork } from '~/composables/utils/priceInWork';

describe('preço em trabalho', () => {
  it.each([
    [1, 'menos de um foco'],
    [3, 'cerca de 1 foco'],
    [8, 'cerca de 1 tarefa média'],
    [15, 'cerca de 1 tarefa média e 2 focos'],
    [25, 'cerca de 2 tarefas médias e 3 focos'],
    [30, 'cerca de 2 tarefas médias e 5 focos'],
  ])('%i moedas: %s', (price, text) => {
    expect(priceInWork(price)).toBe(text);
  });

  it('fica perto do preço em qualquer valor', () => {
    for (let price = 2; price <= 500; price++) {
      const text = priceInWork(price);
      const tasks = Number(/(\d+) tarefa/.exec(text)?.[1] ?? 0);
      const focuses = Number(/(\d+) foco/.exec(text)?.[1] ?? 0);
      expect(Math.abs(tasks * 8 + focuses * 3 - price)).toBeLessThanOrEqual(1.5);
    }
  });
});
