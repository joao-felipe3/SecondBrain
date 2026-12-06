import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useTasksApi } from '~/composables/api/useTasksApi';
import { useProjectsApi } from '~/composables/api/useProjectsApi';
import { useWbsApi } from '~/composables/api/useWbsApi';

// O documento que o Backend exporta (`npm run openapi:export`) e de onde saem os tipos (F-02)
const openapi = JSON.parse(
  readFileSync(resolve(__dirname, '../../../Backend/openapi/openapi.json'), 'utf8'),
) as { paths: Record<string, Record<string, unknown>> };

const routes = Object.entries(openapi.paths).map(([template, methods]) => ({
  template,
  pattern: new RegExp(`^${template.replace(/\{[^}]+\}/g, '[^/]+')}$`),
  methods: new Set(Object.keys(methods)),
}));

/** Rotas do Backend que casam com o pedido (método e caminho, sem a query). */
function matches(method: string, url: string) {
  const path = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0]!;
  return routes.filter((r) => r.pattern.test(path) && r.methods.has(method.toLowerCase()));
}

describe('contrato: os módulos use*Api só chamam rotas que o Backend tem', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('cada chamada casa com uma rota e um método do OpenAPI', async () => {
    const calls: Array<{ method: string; url: string }> = [];
    vi.stubGlobal('$fetch', async (url: string, options: { method?: string } = {}) => {
      calls.push({ method: options.method ?? 'GET', url });
      return {};
    });

    const tasks = useTasksApi();
    await tasks.list();
    await tasks.create({});
    await tasks.update('t1', {});
    await tasks.remove('t1');
    await tasks.concludeTask('t1');
    await tasks.incrementPomodoro('t1');
    await tasks.updatePertEstimate('t1', { optimistic: 1, mostLikely: 2, pessimistic: 3 });
    await tasks.createBulkTasks([]);
    await tasks.fetchAiSuggestions();
    await tasks.createMicroTask({});
    await tasks.moveTaskStatus('t1', { status: 'doing' });
    await tasks.fetchHabitsDashboard('p1');

    const projects = useProjectsApi();
    await projects.list();
    await projects.create({});
    await projects.update('p1', {});
    await projects.remove('p1');
    await projects.fetchProjectTasks('p1');
    await projects.fetchMicroTasks('p1');
    await projects.incrementHours('p1', 1);
    await projects.recalculateProjectStats('p1');
    await projects.planWithAi('p1');
    await projects.suggestAnswer('p1', 'q');
    await projects.refineObjective('p1', 'x');

    const wbs = useWbsApi();
    await wbs.getWbs('p1');
    await wbs.generateWbs('p1', {});
    await wbs.saveWbs('p1', []);
    await wbs.suggestDecomposition('p1', {});
    await wbs.auditLeafDiscrepancy('p1', {});
    await wbs.completeLeafTasks('p1', {});
    await wbs.waveDetailItems('p1', 'w1');
    await wbs.generateSliceTasks('p1', 'w1', 's1', {});
    await wbs.commitWaveTasks('p1', 'w1', []);
    await wbs.saveTasksBulk({});

    const missing = calls.filter((c) => matches(c.method, c.url).length === 0);
    expect(missing).toEqual([]);
    expect(calls.length).toBeGreaterThan(30);
  });
});
