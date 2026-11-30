import {
  LONG_GAP_WAVES,
  buildJourneyBalance,
  taskHours,
  type BalanceItem,
  type BalanceWave,
} from '@src/tasks/services/traceability/utils/journey-balance.util';
import type { ScopePackage } from '@src/tasks/services/traceability/utils/rtm-scope.util';

const pkg = (id: string, estimatedHours: number): ScopePackage => ({
  id,
  name: id.toUpperCase(),
  path: `Raiz > ${id.toUpperCase()}`,
  estimatedHours,
});

/** 12 ondas; a 2 é a ativa */
const makeWaves = (slicesByWave: Record<number, Array<[string, number]>>): BalanceWave[] =>
  Array.from({ length: 12 }, (_, i) => {
    const n = i + 1;
    return {
      waveNumber: n,
      status: n === 1 ? 'completed' : n === 2 ? 'active' : 'planned',
      slices: (slicesByWave[n] || []).map(([wbsNodeId, hours]) => ({ wbsNodeId, hours })),
    };
  });

const item = (id: string, kind: BalanceItem['kind'], packageIds: string[]): BalanceItem => ({
  id,
  description: `Item ${id}`,
  kind,
  packageIds,
});

describe('buildJourneyBalance', () => {
  const packages = [pkg('vocab', 40), pkg('fala', 30), pkg('orfao', 10)];
  const waves = makeWaves({
    1: [['vocab', 10]],
    2: [['vocab', 10]],
    3: [['vocab', 10]],
    9: [['vocab', 10]],
    8: [['fala', 15]],
    10: [['fala', 15]],
  });

  it('soma horas por onda e progresso em horas por item (próprios + herdados)', () => {
    const b = buildJourneyBalance({
      items: [item('obj', 'objective', ['vocab', 'fala']), item('vocab-hab', 'stage', ['vocab'])],
      packages,
      waves,
      tasks: [
        { id: 't1', parentWbsNodeId: 'vocab', isConcluded: true, hours: 6 },
        { id: 't2', parentWbsNodeId: 'vocab', isConcluded: false, hours: 4 },
        { id: 't3', parentWbsNodeId: 'fala', isConcluded: true, hours: 2 },
      ],
    });

    expect(b.currentWave).toBe(2);
    const obj = b.items.find((i) => i.id === 'obj')!;
    expect(obj.plannedHours).toBe(70);
    expect(obj.doneHours).toBe(8);
    expect(obj.timeline).toEqual([
      { waveNumber: 1, hours: 10 },
      { waveNumber: 2, hours: 10 },
      { waveNumber: 3, hours: 10 },
      { waveNumber: 8, hours: 15 },
      { waveNumber: 9, hours: 10 },
      { waveNumber: 10, hours: 15 },
    ]);
    expect(obj.firstWave).toBe(1);
    expect(obj.lastWave).toBe(10);
  });

  it('sessões registradas à mão num pacote contam como feito', () => {
    const b = buildJourneyBalance({
      items: [item('hab', 'habit', ['fala'])],
      packages,
      waves,
      tasks: [{ id: 't3', parentWbsNodeId: 'fala', isConcluded: true, hours: 2 }],
      sessions: [{ packageId: 'fala', hours: 4 }],
    });
    expect(b.items[0].doneHours).toBe(6);
  });

  it('(a) hábito que começa tarde', () => {
    const b = buildJourneyBalance({
      items: [item('conversa', 'habit', ['fala'])],
      packages,
      waves,
      tasks: [],
    });
    const alert = b.alerts.find((a) => a.kind === 'late_habit');
    expect(alert).toMatchObject({ itemId: 'conversa', waveNumber: 8 });
    expect(alert?.message).toContain('só começa na Onda 8 (a atual é a 2)');
  });

  it('hábito que começa na onda seguinte não gera alerta', () => {
    const early = makeWaves({ 3: [['fala', 5]] });
    const b = buildJourneyBalance({
      items: [item('h', 'habit', ['fala'])],
      packages,
      waves: early,
      tasks: [],
    });
    expect(b.alerts.some((a) => a.kind === 'late_habit')).toBe(false);
  });

  it('(b) buraco longo num item já iniciado (o objetivo não conta)', () => {
    const b = buildJourneyBalance({
      items: [item('etapa', 'stage', ['vocab']), item('obj', 'objective', ['vocab'])],
      packages,
      waves,
      tasks: [],
    });
    const gaps = b.alerts.filter((a) => a.kind === 'long_gap');
    expect(gaps).toHaveLength(1);
    expect(gaps[0]).toMatchObject({ itemId: 'etapa', waveNumber: 4 });
    expect(gaps[0].message).toContain('fica 5 ondas sem trabalho (Ondas 4–8)');
    expect(b.items.find((i) => i.id === 'etapa')!.gaps).toEqual([{ from: 4, to: 8 }]);
  });

  it(`buraco de até ${LONG_GAP_WAVES} ondas é tolerado`, () => {
    const short = makeWaves({ 2: [['vocab', 5]], 7: [['vocab', 5]] });
    const b = buildJourneyBalance({
      items: [item('e', 'stage', ['vocab'])],
      packages,
      waves: short,
      tasks: [],
    });
    expect(b.alerts.some((a) => a.kind === 'long_gap')).toBe(false);
  });

  it('(c) pacote órfão e (d) item fora do escopo', () => {
    const b = buildJourneyBalance({
      items: [item('a', 'stage', ['vocab', 'fala']), item('vazio', 'action', [])],
      packages,
      waves,
      tasks: [],
    });
    const orphan = b.alerts.find((a) => a.kind === 'orphan_packages');
    expect(orphan?.packageIds).toEqual(['orfao']);
    expect(orphan?.message).toContain('1 pacote da WBS não serve a nenhum item da jornada: ORFAO');
    expect(b.orphanPackages).toEqual([{ id: 'orfao', name: 'ORFAO', hours: 10 }]);

    const unscoped = b.alerts.find((a) => a.kind === 'unscoped');
    expect(unscoped?.message).toContain('"Item vazio" não tem nenhum pacote da WBS');
  });

  it('sem jornada não acusa pacotes órfãos', () => {
    const b = buildJourneyBalance({ items: [], packages, waves, tasks: [] });
    expect(b.alerts).toEqual([]);
  });

  it('horas da tarefa: PERT → pomodoros → 1h', () => {
    expect(taskHours({ pertExpectedMinutes: 90 })).toBe(1.5);
    expect(taskHours({ pomodorosPlanned: 3 })).toBe(1.5);
    expect(taskHours({})).toBe(1);
  });
});
