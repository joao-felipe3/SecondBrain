import { toTaskRecord } from '@src/tasks/domain/task-record.mapper';
import {
  CLOSING_TUNING,
  cleanSteps,
  destinationOf,
  isPendingOfDay,
  withSteps,
} from '@src/routine/closing/closing.util';

const DAY = '2026-12-09';
const task = (extra: Record<string, unknown> = {}) =>
  toTaskRecord({ _id: 'a'.repeat(24), name: 'T', deadline: new Date('2026-12-20T12:00:00Z'), ...extra });

describe('destinationOf', () => {
  it('aceita os quatro destinos e cai em guardar para qualquer outra coisa', () => {
    for (const d of ['anchor', 'park', 'archive', 'split']) expect(destinationOf(d)).toBe(d);
    expect(destinationOf(undefined)).toBe('park');
    expect(destinationOf('delete')).toBe('park');
  });
});

describe('cleanSteps', () => {
  it('tira vazios e repetidos, apara espaços e limita a quantidade', () => {
    expect(cleanSteps(['  abrir o arquivo ', '', 'Abrir o arquivo', 3, 'ler'])).toEqual([
      'abrir o arquivo',
      'ler',
    ]);
    const many = Array.from({ length: 20 }, (_, i) => `passo ${i}`);
    expect(cleanSteps(many)).toHaveLength(CLOSING_TUNING.stepsMax);
    expect(cleanSteps('nada')).toEqual([]);
  });
});

describe('isPendingOfDay', () => {
  it('conta a presa a uma âncora do dia, a em andamento e a que vence no dia', () => {
    expect(isPendingOfDay(task({ anchorBlockId: 'lunch', anchorDay: DAY }), DAY)).toBe(true);
    expect(isPendingOfDay(task({ status: 'doing' }), DAY)).toBe(true);
    expect(isPendingOfDay(task({ deadline: new Date('2026-12-09T15:00:00Z') }), DAY)).toBe(true);
  });

  it('não conta concluída, guardada nem tarefa sem relação com o dia', () => {
    expect(isPendingOfDay(task({ isConcluded: true, status: 'doing' }), DAY)).toBe(false);
    expect(isPendingOfDay(task({ status: 'doing', shelf: 'parked' }), DAY)).toBe(false);
    expect(isPendingOfDay(task(), DAY)).toBe(false);
  });

  it('respeita o fuso: 23:30 de ontem em Brasília ainda é o dia anterior', () => {
    const lateYesterday = task({ deadline: new Date('2026-12-09T02:30:00Z') });
    expect(isPendingOfDay(lateYesterday, DAY, 180)).toBe(false);
    expect(isPendingOfDay(lateYesterday, '2026-12-08', 180)).toBe(true);
  });
});

describe('withSteps', () => {
  it('acrescenta os passos novos no fim do checklist, sem repetir os que já existem', () => {
    const out = withSteps([{ item: 'ler', completed: true, order: 0 }], ['Ler', 'resumir']);
    expect(out).toEqual([
      { item: 'ler', completed: true, order: 0 },
      { item: 'resumir', completed: false, order: 1 },
    ]);
  });
});
