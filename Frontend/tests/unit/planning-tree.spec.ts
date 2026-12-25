import { describe, expect, it } from 'vitest';
import {
  countLeaves,
  extractWbsNodes,
  isValidHours,
  sumHours,
  type WBSNodeUI,
} from '~/features/projects/composables/planningTree';

const node = (name: string, hours: number, children?: WBSNodeUI[]): WBSNodeUI => ({
  name,
  level: 1,
  estimatedHours: hours,
  children,
});

describe('planningTree', () => {
  it('isValidHours é a regra 8/80, com os dois limites incluídos', () => {
    expect(isValidHours(7.9)).toBe(false);
    expect(isValidHours(8)).toBe(true);
    expect(isValidHours(80)).toBe(true);
    expect(isValidHours(80.1)).toBe(false);
    expect(isValidHours(0)).toBe(false);
  });

  it('countLeaves e sumHours só olham as folhas, em qualquer profundidade', () => {
    const tree = [
      node('A', 999, [node('A1', 999, [node('folha 1', 20), node('folha 2', 30)]), node('A2', 10)]),
      node('B', 40),
      node('C', 5, []), // lista de filhos vazia conta como folha
    ];
    expect(countLeaves(tree)).toBe(5);
    expect(sumHours(tree)).toBe(20 + 30 + 10 + 40 + 5);
    expect(countLeaves([])).toBe(0);
    expect(sumHours([])).toBe(0);
  });

  it('sumHours trata horas ausentes como zero', () => {
    expect(sumHours([{ name: 'x', level: 1 } as WBSNodeUI, node('y', 12)])).toBe(12);
  });

  it('extractWbsNodes lê `nodes`, depois `wbs`, depois a própria lista', () => {
    const a = [node('a', 10)];
    const b = [node('b', 10)];
    expect(extractWbsNodes({ nodes: a, wbs: b })).toBe(a);
    expect(extractWbsNodes({ wbs: b })).toBe(b);
    expect(extractWbsNodes(b)).toBe(b);
    expect(extractWbsNodes({})).toEqual([]);
  });

  it('extractWbsNodes recusa uma resposta que não é lista', () => {
    expect(() => extractWbsNodes({ nodes: 'lixo' as never })).toThrow(
      'Resposta inválida da geração WBS',
    );
    expect(() => extractWbsNodes({ wbs: { a: 1 } as never })).toThrow(
      'Resposta inválida da geração WBS',
    );
  });
});
