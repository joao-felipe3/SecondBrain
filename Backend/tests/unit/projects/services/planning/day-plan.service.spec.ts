import { DayPlanService } from '@src/projects/services/planning/day-plan.service';

const TODAY = '2026-12-03';
const at = (day: string) => new Date(`${day}T15:00:00.000Z`);

/** `find` que devolve a lista (com ou sem `sort`), no formato das cadeias do Mongoose. */
const finder = (rows: () => unknown[]) =>
  jest.fn().mockImplementation(() => {
    const chain: any = {
      sort: () => chain,
      lean: () => chain,
      exec: () => Promise.resolve(rows()),
    };
    return chain;
  });

describe('DayPlanService', () => {
  let service: DayPlanService;
  let tasks: any[];
  let deps: any[];
  let waves: any[];
  let projects: any[];
  let alerts: { createUnique: jest.Mock };

  const build = () => {
    alerts = { createUnique: jest.fn().mockResolvedValue({}) };
    service = new DayPlanService(
      { find: finder(() => tasks) } as any,
      { find: finder(() => projects) } as any,
      { find: finder(() => waves) } as any,
      { find: finder(() => deps) } as any,
      alerts as any,
    );
  };

  beforeEach(() => {
    tasks = [];
    deps = [];
    waves = [];
    projects = [];
    build();
  });

  const row = (id: string, day: string, extra: Record<string, unknown> = {}) => ({
    _id: id,
    name: `Tarefa ${id}`,
    status: 'todo',
    priority: 1,
    pomodorosPlanned: 4,
    deadline: at(day),
    ...extra,
  });
  const query = (extra: Record<string, unknown> = {}) => ({
    date: TODAY,
    capacityMinutes: 240,
    tzOffsetMinutes: 180,
    ...extra,
  });

  it('plano simples: top, risco e lista de hoje a partir das tarefas abertas', async () => {
    tasks = [row('a', TODAY), row('b', '2026-12-01')];
    const plan = await service.getPlan(query());
    expect(plan.date).toBe(TODAY);
    expect(plan.top.map((t) => t.task.id)).toEqual(['b', 'a']);
    expect(plan.risks.map((r) => r.task.id)).toEqual(['b', 'a']);
    expect(plan.today.shown).toHaveLength(2);
  });

  it('dependência: bloqueada some do top e diz por quem; quem libera ganha ponto e a razão', async () => {
    tasks = [row('pre', TODAY, { name: 'Ler o capítulo' }), row('dep', TODAY)];
    deps = [{ taskId: 'dep', dependsOnTaskId: 'pre' }];
    const plan = await service.getPlan(query());
    expect(plan.top.map((t) => t.task.id)).toEqual(['pre']);
    expect(plan.top[0].reasons).toContain('Libera 1 tarefa');
    const dep = plan.today.shown.find((t) => t.task.id === 'dep')!;
    expect(dep.reasons).toContain('Bloqueada por “Ler o capítulo”');
  });

  it('dependência de tarefa que já não está aberta (ou de fora) não bloqueia', async () => {
    tasks = [row('dep', TODAY)];
    deps = [{ taskId: 'dep', dependsOnTaskId: 'ja-feita' }];
    const plan = await service.getPlan(query());
    expect(plan.top.map((t) => t.task.id)).toEqual(['dep']);
  });

  it('onda: a ativa é a atual, a seguinte e as distantes descem; concluída sobe um pouco', async () => {
    waves = [
      { _id: 'w1', projectId: 'p', status: 'completed' },
      { _id: 'w2', projectId: 'p', status: 'active' },
      { _id: 'w3', projectId: 'p', status: 'planned' },
      { _id: 'w4', projectId: 'p', status: 'planned' },
    ];
    tasks = [
      row('velha', TODAY, { project: 'p', waveId: 'w1' }),
      row('atual', TODAY, { project: 'p', waveId: 'w2' }),
      row('longe', TODAY, { project: 'p', waveId: 'w4' }),
    ];
    const plan = await service.getPlan(query());
    const reasons = (id: string) => plan.today.shown.find((t) => t.task.id === id)!.reasons;
    expect(reasons('atual')).toContain('Da onda atual');
    expect(reasons('velha')).toContain('Sobrou de uma onda concluída');
    expect(reasons('longe')).toContain('De uma onda futura');
    expect(plan.top[0].task.id).toBe('atual');
  });

  it('sem onda ativa, a primeira não concluída é a atual', async () => {
    waves = [
      { _id: 'w1', projectId: 'p', status: 'completed' },
      { _id: 'w2', projectId: 'p', status: 'planned' },
    ];
    tasks = [row('a', TODAY, { project: 'p', waveId: 'w2' })];
    const plan = await service.getPlan(query());
    expect(plan.top[0].reasons).toContain('Da onda atual');
  });

  it('prazo do projeto próximo sobe; o projeto Cotidiano (rotina) nunca conta', async () => {
    projects = [
      { _id: 'p', deadline: at('2026-12-10') },
      { _id: 'cot', deadline: at('2126-12-03'), kind: 'routine' },
    ];
    tasks = [row('a', TODAY, { project: 'p' }), row('b', TODAY, { project: 'cot' })];
    const plan = await service.getPlan(query());
    const reasons = (id: string) => plan.top.find((t) => t.task.id === id)!.reasons;
    expect(reasons('a')).toContain('O projeto vence em 7 dias');
    expect(reasons('b').join(' ')).not.toContain('projeto');
  });

  it('os pesos e o tamanho do Hoje vêm da consulta', async () => {
    tasks = [row('a', TODAY, { priority: 4 })];
    const normal = await service.getPlan(query());
    const noPriority = await service.getPlan(query({ weightPriority: 0 }));
    expect(normal.top[0]!.score - noPriority.top[0]!.score).toBe(4 * 12);

    tasks = Array.from({ length: 9 }, (_, i) => row(`t${i}`, TODAY));
    expect((await service.getPlan(query({ todayMax: 3 }))).today.shown).toHaveLength(3);
    expect((await service.getPlan(query())).today.shown).toHaveLength(7);
  });

  it('a capacidade padrão é de 240 minutos', async () => {
    tasks = [row('a', TODAY)];
    const plan = await service.getPlan({ date: TODAY });
    expect(plan.capacityMinutes).toBe(240);
  });

  describe('alertas de risco', () => {
    it('cria um alerta por tarefa em risco, com a data sugerida, e conta os criados', async () => {
      tasks = [row('a', '2026-12-01', { project: 'p' }), row('b', TODAY)];
      const result = await service.syncRiskAlerts(query({ userId: 'u1' }));
      expect(result).toEqual({ created: 2, risks: 2 });
      const [input, since] = alerts.createUnique.mock.calls[0]!;
      expect(input).toMatchObject({ userId: 'u1', taskId: 'a', projectId: 'p', type: 'error' });
      expect(input.message).toContain('Atrasada há 2 dias');
      expect(input.recommendation).toMatch(/^Replanejar para \d{2}\/\d{2}$/);
      // meia-noite local do cliente (UTC-3) do dia 03/12
      expect(since).toEqual(new Date('2026-12-03T03:00:00.000Z'));
      expect(alerts.createUnique.mock.calls[1]![0].type).toBe('warning');
    });

    it('repetir no mesmo dia não duplica (o serviço de alertas recusa e o contador não sobe)', async () => {
      tasks = [row('a', '2026-12-01')];
      alerts.createUnique.mockResolvedValue(null);
      expect(await service.syncRiskAlerts(query())).toEqual({ created: 0, risks: 1 });
    });

    it('sem tarefas em risco, não cria nada', async () => {
      tasks = [row('a', '2026-12-30')];
      expect(await service.syncRiskAlerts(query())).toEqual({ created: 0, risks: 0 });
      expect(alerts.createUnique).not.toHaveBeenCalled();
    });
  });
});
