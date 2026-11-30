import { buildDependencyMap, MapTask } from '@src/projects/services/strategy/utils/dependency-map.util';

const task = (id: string, hours = 1, extra: Partial<MapTask> = {}): MapTask => ({
  id,
  name: id.toUpperCase(),
  hours,
  ...extra,
});
const dep = (taskId: string, dependsOnTaskId: string) => ({ taskId, dependsOnTaskId });

describe('buildDependencyMap', () => {
  it('separa liberadas, bloqueadas e concluídas', () => {
    const tasks = [task('a', 2, { isConcluded: true }), task('b', 1), task('c', 3)];
    const map = buildDependencyMap(tasks, tasks, [dep('b', 'a'), dep('c', 'b')]);

    const status = Object.fromEntries(map.nodes.map((n) => [n.id, n.status]));
    expect(status).toEqual({ a: 'done', b: 'ready', c: 'blocked' });
    expect(map.totals).toEqual({ tasks: 3, doneTasks: 1, openHours: 4, readyCount: 1 });
  });

  it('gargalos: tarefas abertas que mais liberam horas depois delas', () => {
    // a → b → d ; a → c ; e solta
    const tasks = [task('a', 1), task('b', 2), task('c', 4), task('d', 3), task('e', 5)];
    const map = buildDependencyMap(tasks, tasks, [dep('b', 'a'), dep('c', 'a'), dep('d', 'b')]);

    const a = map.nodes.find((n) => n.id === 'a')!;
    expect(a).toMatchObject({ unlocksCount: 3, unlocksHours: 9 });
    expect(map.bottlenecks.map((b) => b.id)).toEqual(['a', 'b']);
    expect(map.bottlenecks.some((b) => b.id === 'e')).toBe(false);
  });

  it('sequência mais longa em horas, com as arestas marcadas', () => {
    const tasks = [task('a', 1), task('b', 2), task('c', 4), task('d', 3)];
    const map = buildDependencyMap(tasks, tasks, [dep('b', 'a'), dep('c', 'a'), dep('d', 'b')]);

    // a→c = 5h ; a→b→d = 6h
    expect(map.longestChain).toEqual({ taskIds: ['a', 'b', 'd'], hours: 6 });
    expect(
      map.edges
        .filter((e) => e.onLongestChain)
        .map((e) => `${e.from}>${e.to}`)
        .sort(),
    ).toEqual(['a>b', 'b>d']);
    expect(map.nodes.find((n) => n.id === 'c')!.onLongestChain).toBe(false);
  });

  it('sem encadeamento não há "sequência mais longa"', () => {
    const tasks = [task('a', 3), task('b', 1)];
    expect(buildDependencyMap(tasks, tasks, []).longestChain).toEqual({ taskIds: [], hours: 0 });
  });

  it('predecessora aberta de outra onda bloqueia e aparece como bloqueio externo', () => {
    const scope = [task('b', 1)];
    const all = [task('x', 2), task('y', 1, { isConcluded: true }), ...scope];
    const map = buildDependencyMap(scope, all, [dep('b', 'x'), dep('b', 'y')]);

    expect(map.edges).toEqual([]);
    expect(map.nodes[0]).toMatchObject({
      status: 'blocked',
      externalBlockers: [{ id: 'x', name: 'X' }],
    });
  });

  it('ignora ciclos sem travar, duplicatas e auto-dependência', () => {
    const tasks = [task('a'), task('b'), task('c')];
    const map = buildDependencyMap(tasks, tasks, [
      dep('b', 'a'),
      dep('b', 'a'),
      dep('a', 'a'),
      dep('c', 'b'),
      dep('b', 'c'),
    ]);

    expect(map.nodes).toHaveLength(3);
    expect(map.edges).toHaveLength(3);
    expect(map.cycleEdges).toBe(2);
    expect(map.nodes[0].id).toBe('a');
  });
});
