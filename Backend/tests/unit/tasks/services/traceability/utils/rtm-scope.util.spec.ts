import {
  buildJourneyScope,
  horizonWaveNumbers,
  scopeCoverage,
  wbsPackages,
} from '@src/tasks/services/traceability/utils/rtm-scope.util';

const packages = wbsPackages([
  { id: 'd1', name: 'Fundamentos', parentId: null },
  { id: 'p1', name: 'Pinyin', parentId: 'd1', estimatedHours: 20 },
  { id: 'p2', name: 'Ditados', parentId: 'd1', estimatedHours: 16 },
  { id: 'p3', name: 'HSK 3', parentId: 'd1', estimatedHours: 30 },
]);

const waves = [
  {
    waveNumber: 1,
    status: 'active' as const,
    slices: [{ wbsNodeId: 'p1', status: 'detailed' as const }],
  },
  {
    waveNumber: 2,
    status: 'planned' as const,
    slices: [{ wbsNodeId: 'p2', status: 'planned' as const }],
  },
  {
    waveNumber: 9,
    status: 'planned' as const,
    slices: [{ wbsNodeId: 'p3', status: 'planned' as const }],
  },
];

describe('rtm-scope.util', () => {
  it('pacotes são as folhas, com caminho', () => {
    expect(packages.map((p) => p.path)).toEqual([
      'Fundamentos > Pinyin',
      'Fundamentos > Ditados',
      'Fundamentos > HSK 3',
    ]);
  });

  it('horizonte = onda ativa + seguinte', () => {
    expect(horizonWaveNumbers(waves)).toEqual([1, 2]);
  });

  it('status pelo andamento do pacote nas ondas', () => {
    const scope = buildJourneyScope({
      requirements: [
        { id: 'a', wbsNodeIds: ['p1'] },
        { id: 'b', wbsNodeIds: ['p2'] },
        { id: 'c', wbsNodeIds: ['p3'] },
        { id: 'd' },
        { id: 'e', wbsNodeIds: ['nao-existe'] },
      ],
      packages,
      waves,
      tasks: [
        { id: 't1', parentWbsNodeId: 'p1', isConcluded: true },
        { id: 't2', parentWbsNodeId: 'p1', isConcluded: false },
      ],
    });

    expect(scope.get('a')).toMatchObject({ status: 'in_progress', taskCount: 2, doneCount: 1 });
    expect(scope.get('b')).toMatchObject({ status: 'due', nextWave: 2 });
    expect(scope.get('c')).toMatchObject({ status: 'planned', nextWave: 9, waveNumbers: [9] });
    expect(scope.get('d')?.status).toBe('unscoped');
    expect(scope.get('e')?.status).toBe('unscoped');
  });

  it('concluído quando todas as tarefas terminaram e nada falta detalhar', () => {
    const scope = buildJourneyScope({
      requirements: [{ id: 'a', wbsNodeIds: ['p1'] }],
      packages,
      waves,
      tasks: [{ id: 't1', parentWbsNodeId: 'p1', isConcluded: true }],
    });
    expect(scope.get('a')?.status).toBe('done');
  });

  it('pais herdam os pacotes dos filhos; vínculo antigo por tarefa conta pelo pacote da tarefa', () => {
    const scope = buildJourneyScope({
      requirements: [
        { id: 'obj' },
        { id: 'hab', parentItemId: 'obj' },
        { id: 'act', parentItemId: 'hab', taskIds: ['t9'] },
      ],
      packages,
      waves,
      tasks: [{ id: 't9', parentWbsNodeId: 'p3', isConcluded: false }],
    });
    expect(scope.get('obj')?.packageIds).toEqual(['p3']);
    expect(scope.get('obj')?.ownPackageIds).toEqual([]);
    expect(scope.get('act')?.ownPackageIds).toEqual(['p3']);
  });

  it('pacote fora de qualquer onda fica "sem onda" (replanejar)', () => {
    const scope = buildJourneyScope({
      requirements: [{ id: 'a', wbsNodeIds: ['p3'] }],
      packages,
      waves: [],
      tasks: [],
    });
    expect(scope.get('a')?.status).toBe('unplanned');
  });

  it('cobertura conta só lacunas de escopo, não ondas futuras', () => {
    const scope = buildJourneyScope({
      requirements: [{ id: 'a', wbsNodeIds: ['p3'] }, { id: 'b' }],
      packages,
      waves,
      tasks: [],
    });
    expect(scopeCoverage(scope)).toEqual({ coverage: 50, unscoped: ['b'], due: [] });
  });
});
