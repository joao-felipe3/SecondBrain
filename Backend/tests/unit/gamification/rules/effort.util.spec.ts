import {
  baseRpe,
  effortCost,
  effortFacts,
  estimateRpe,
  isHeavy,
  isLight,
  periodOfMinute,
  type EffortAnswer,
} from '@src/gamification/rules/effort.util';
import { routineEnergyCost, type RoutineBlockData } from '@src/routine/routine.util';

const quest = (extra: Partial<EffortAnswer> = {}) => ({
  taskKind: 'quest' as const,
  difficulty: 2,
  tags: ['chinês'],
  minutes: 60,
  period: 1,
  ...extra,
});
const answer = (rpe: number, extra: Partial<EffortAnswer> = {}): EffortAnswer => ({
  ...quest(extra),
  rpe,
});

describe('custo de uma tarefa', () => {
  it('horas × RPE × 2, até 100', () => {
    expect(effortCost(120, 8)).toBe(32);
    expect(effortCost(60, 5)).toBe(10);
    expect(effortCost(30, 2)).toBe(2);
    expect(effortCost(300, 10)).toBe(100);
    expect(effortCost(900, 10)).toBe(100);
    expect(effortCost(-5, 10)).toBe(0);
  });

  it('ponto de partida pela dificuldade, com manutenção leve', () => {
    expect([0, 1, 2, 3, 5].map((difficulty) => baseRpe(quest({ difficulty })))).toEqual([3, 3, 5, 7, 7]);
    expect(baseRpe(quest({ difficulty: null as never }))).toBe(5);
    expect(baseRpe(quest({ taskKind: 'upkeep', difficulty: 4 }))).toBe(2);
  });
});

describe('aprendizado', () => {
  it('três respostas parecidas pesam metade: média sempre 8 passa de 5 para 6,5', () => {
    expect(estimateRpe(quest(), [])).toBe(5);
    expect(estimateRpe(quest(), [answer(8), answer(8), answer(8)])).toBe(6.5);
  });

  it('outra tag, outro período e outra duração pesam menos; manutenção não ensina missão', () => {
    const three = (extra: Partial<EffortAnswer>) => [0, 1, 2].map(() => answer(8, extra));
    const same = estimateRpe(quest(), three({}));
    for (const other of [{ tags: ['casa'] }, { period: 3 }, { minutes: 180 }]) {
      const rpe = estimateRpe(quest(), three(other));
      expect(rpe).toBeLessThan(same);
      expect(rpe).toBeGreaterThan(5);
    }
    expect(estimateRpe(quest(), three({ taskKind: 'upkeep' }))).toBe(5);
  });

  it('tarefas sem etiqueta ensinam umas às outras', () => {
    const none = { tags: [] };
    expect(estimateRpe(quest(none), [answer(8, none), answer(8, none), answer(8, none)])).toBe(6.5);
    expect(estimateRpe(quest(none), [answer(8)])).toBeLessThan(5.5);
  });

  it('nunca sai de 1 a 10', () => {
    const many = (rpe: number, difficulty: number) =>
      Array.from({ length: 50 }, () => answer(rpe, { difficulty }));
    expect(estimateRpe(quest({ difficulty: 3 }), many(10, 0))).toBe(10);
    expect(estimateRpe(quest({ difficulty: 0 }), many(1, 3))).toBe(1);
  });
});

describe('leitura da tarefa', () => {
  it('junta as etiquetas e usa o projeto quando não há nenhuma', () => {
    expect(effortFacts({ themeTag: ['#Chinês', ' '], contextTag: 'Casa', difficult: 2 })).toEqual({
      taskKind: 'quest',
      difficulty: 2,
      tags: ['chinês', 'casa'],
    });
    expect(effortFacts({ project: 'p1', kind: 'upkeep' })).toEqual({
      taskKind: 'upkeep',
      difficulty: null,
      tags: ['project:p1'],
    });
  });

  it('pesada: difícil ou RPE 7+; leve: até 4 e não difícil', () => {
    expect(isHeavy(quest({ difficulty: 3 }), 5)).toBe(true);
    expect(isHeavy(quest(), 7)).toBe(true);
    expect(isHeavy(quest(), 6.9)).toBe(false);
    expect(isLight(quest(), 4)).toBe(true);
    expect(isLight(quest({ difficulty: 3 }), 4)).toBe(false);
  });

  it('período em blocos de 6 h', () => {
    expect([0, 359, 360, 1080, 1439, 1500].map(periodOfMinute)).toEqual([0, 0, 1, 3, 3, 3]);
  });
});

describe('custo de energia da rotina', () => {
  // 2026-12-21 é uma segunda-feira
  const block = (id: string, startMinute: number, energyCost: number | null): RoutineBlockData => ({
    id,
    name: id,
    kind: 'work',
    daysOfWeek: [1],
    startMinute,
    durationMinutes: 60,
    energyCost,
  });
  const blocks = [block('aula', 480, 10), block('trabalho', 780, 25), block('almoco', 720, null)];

  it('soma os blocos do dia e ignora os que já terminaram antes da leitura', () => {
    expect(routineEnergyCost(blocks, '2026-12-21')).toBe(35);
    expect(routineEnergyCost(blocks, '2026-12-21', 600)).toBe(25);
    expect(routineEnergyCost(blocks, '2026-12-22')).toBe(0);
  });
});
