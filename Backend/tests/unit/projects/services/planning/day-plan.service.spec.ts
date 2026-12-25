import { DayPlanService } from '@src/projects/services/planning/day-plan.service';
import { InMemoryProjectRepository, InMemoryTaskRepository } from '../../../helpers/repositories';
import { absencesOf } from '../../../helpers/absences';
import type { DaySpan } from '@src/shared/absence/absence.util';

const TODAY = '2026-12-03';
const [DAY_BEFORE, NEXT, IN_3_DAYS, IN_4_DAYS] = [
  '2026-12-02',
  '2026-12-04',
  '2026-12-06',
  '2026-12-07',
];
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
  let away: DaySpan[];
  let waves: any[];
  let projects: any[];
  let alerts: { createUnique: jest.Mock };
  let explainAi: { explain: jest.Mock };
  let settings: { getSettings: jest.Mock };
  let routine: { capacityFor: jest.Mock; commitmentMinutesFrom: jest.Mock };
  let dayEnergy: { factorFor: jest.Mock };
  let lightWeeks: { accepted: jest.Mock };

  const build = () => {
    alerts = { createUnique: jest.fn().mockResolvedValue({}) };
    explainAi = {
      explain: jest.fn().mockResolvedValue({ available: true, summary: 'ok', items: [], cached: false }),
    };
    settings = { getSettings: jest.fn().mockResolvedValue({ dayPlanAiEnabled: true }) };
    // sem rotina e sem compromissos: vale a capacidade do pedido
    routine = {
      capacityFor: jest.fn().mockResolvedValue(null),
      commitmentMinutesFrom: jest.fn().mockResolvedValue([0]),
    };
    lightWeeks = { accepted: jest.fn().mockResolvedValue(null) };
    dayEnergy = { factorFor: jest.fn().mockResolvedValue(1) };
    // os repositórios em memória leem as listas do teste na hora da consulta (o teste as troca depois do build)
    const taskRepo = new InMemoryTaskRepository();
    const projectRepo = new InMemoryProjectRepository();
    jest.spyOn(taskRepo, 'find').mockImplementation((criteria, options) => {
      taskRepo.rows.clear();
      taskRepo.seed(...tasks);
      return InMemoryTaskRepository.prototype.find.call(taskRepo, criteria, options);
    });
    jest.spyOn(projectRepo, 'find').mockImplementation((criteria) => {
      projectRepo.rows.clear();
      projectRepo.seed(...projects);
      return InMemoryProjectRepository.prototype.find.call(projectRepo, criteria);
    });
    service = new DayPlanService(
      taskRepo,
      projectRepo,
      { find: finder(() => waves) } as any,
      { find: finder(() => deps) } as any,
      alerts as any,
      explainAi as any,
      settings as any,
      routine as any,
      absencesOf(away),
      undefined,
      dayEnergy as any,
      undefined,
      lightWeeks as any,
    );
  };

  beforeEach(() => {
    tasks = [];
    away = [];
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

  it('na ausência o plano sai vazio e não cria alerta', async () => {
    tasks = [row('a', TODAY), row('b', '2026-12-01')];
    away.push({ from: TODAY, to: TODAY });
    const plan = await service.getPlan(query());
    expect(plan).toMatchObject({ away: { from: TODAY, to: TODAY }, capacityMinutes: 0, top: [] });
    expect(plan.today.shown).toEqual([]);
    expect(await service.syncRiskAlerts(query())).toEqual({ created: 0, risks: 0 });
  });

  it('o que venceu numa ausência que acabou ontem vence hoje, com o prazo gravado intacto', async () => {
    tasks = [row('a', '2026-12-01')];
    away.push({ from: '2026-11-30', to: DAY_BEFORE });
    const plan = await service.getPlan(query());
    expect(plan.away).toBeNull();
    expect(plan.top[0].reasons).toContain('Vence hoje');
    expect(plan.top[0].task.deadline).toEqual(at('2026-12-01'));
  });

  it('não sugere remarcar para um dia de ausência', async () => {
    tasks = [row('b', '2026-12-01', { pomodorosPlanned: 8 }), row('a', TODAY)];
    away.push({ from: NEXT, to: IN_3_DAYS });
    const plan = await service.getPlan(query());
    expect(plan.risks.find((risk) => risk.task.id === 'b')?.suggestedDay).toBe(IN_4_DAYS);
  });

  it('tarefas concluídas ou em "done" não entram no plano', async () => {
    tasks = [
      row('a', TODAY),
      row('feita', TODAY, { isConcluded: true }),
      row('no-done', TODAY, { status: 'done' }),
    ];
    const plan = await service.getPlan(query());
    expect(plan.today.shown.map((t) => t.task.id)).toEqual(['a']);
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
    expect(normal.top[0].score - noPriority.top[0].score).toBe(4 * 12);

    tasks = Array.from({ length: 9 }, (_, i) => row(`t${i}`, TODAY));
    expect((await service.getPlan(query({ todayMax: 3 }))).today.shown).toHaveLength(3);
    expect((await service.getPlan(query())).today.shown).toHaveLength(7);
  });

  it('a capacidade padrão é de 240 minutos', async () => {
    tasks = [row('a', TODAY)];
    const plan = await service.getPlan({ date: TODAY });
    expect(plan.capacityMinutes).toBe(240);
  });

  describe('explicar com IA', () => {
    it('manda para a IA só as tarefas do top (id, nome e razões) e a capacidade em pomodoros', async () => {
      tasks = [row('a', TODAY, { priority: 4 }), row('b', '2026-12-04')];
      const result = await service.explain(query({ userId: 'ana', capacityMinutes: 240 }));
      expect(result).toMatchObject({ available: true });
      const [request, aiEnabled] = explainAi.explain.mock.calls[0]!;
      expect(request).toMatchObject({ userId: 'ana', today: TODAY, capacityPomodoros: 8 });
      expect(request.tasks.map((t: any) => t.id)).toEqual(['a', 'b']);
      expect(request.tasks[0]).toEqual({
        id: 'a',
        name: 'Tarefa a',
        reasons: expect.arrayContaining(['Vence hoje']),
      });
      expect(Object.keys(request.tasks[0]).sort()).toEqual(['id', 'name', 'reasons']); // nada mais sai daqui
      expect(aiEnabled).toBe(true);
    });

    it('IA desligada nas configurações avisa o serviço; sem configurações, segue ligada', async () => {
      tasks = [row('a', TODAY)];
      settings.getSettings.mockResolvedValue({ dayPlanAiEnabled: false });
      await service.explain(query());
      expect(explainAi.explain.mock.calls[0]![1]).toBe(false);

      settings.getSettings.mockRejectedValue(new Error('sem banco'));
      await service.explain(query());
      expect(explainAi.explain.mock.calls[1]![1]).toBe(true);
    });

    it('sem usuário informado usa default-user', async () => {
      tasks = [row('a', TODAY)];
      await service.explain(query());
      expect(explainAi.explain.mock.calls[0]![0].userId).toBe('default-user');
      expect(settings.getSettings).toHaveBeenCalledWith('default-user');
    });
  });

  describe('capacidade do dia (rotina, Fase 9)', () => {
    it('sem rotina, vale a capacidade do pedido, e o plano diz de onde veio', async () => {
      const plan = await service.getPlan(query({ capacityMinutes: 300 }));
      expect(plan).toMatchObject({ capacityMinutes: 300, capacitySource: 'query' });
    });

    it('sem rotina e sem pedido, vale o padrão', async () => {
      const plan = await service.getPlan({ date: TODAY, tzOffsetMinutes: 180 });
      expect(plan).toMatchObject({ capacityMinutes: 240, capacitySource: 'default' });
    });

    it('com rotina, a capacidade vem dela, mesmo que o cliente peça outra', async () => {
      routine.capacityFor.mockResolvedValue(150);
      const plan = await service.getPlan(query({ capacityMinutes: 240, userId: 'u1' }));
      expect(plan).toMatchObject({ capacityMinutes: 150, capacitySource: 'routine' });
      expect(routine.capacityFor).toHaveBeenCalledWith('u1', TODAY);
    });

    it('a capacidade da rotina limita os blocos sugeridos', async () => {
      tasks = [row('a', TODAY, { pomodorosPlanned: 8 })];
      routine.capacityFor.mockResolvedValue(60); // 2 pomodoros de 30 min
      const plan = await service.getPlan(query());
      expect(plan.blocks.reduce((sum, b) => sum + b.pomodoros, 0)).toBeLessThanOrEqual(2);
    });

    it('rotina com zero minutos livres vale zero, e não cai no padrão', async () => {
      routine.capacityFor.mockResolvedValue(0);
      expect((await service.getPlan(query())).capacityMinutes).toBe(0);
    });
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

    it('desligado pela pessoa, o plano mostra o risco e nenhum alerta é criado', async () => {
      tasks = [row('a', '2026-12-01')];
      settings.getSettings.mockResolvedValue({ mutedSuggestions: ['risk-alerts'] });
      expect(await service.syncRiskAlerts(query())).toEqual({ created: 0, risks: 1 });
      expect(alerts.createUnique).not.toHaveBeenCalled();
    });

    it('sem tarefas em risco, não cria nada', async () => {
      tasks = [row('a', '2026-12-30')];
      expect(await service.syncRiskAlerts(query())).toEqual({ created: 0, risks: 0 });
      expect(alerts.createUnique).not.toHaveBeenCalled();
    });
  });

  it('o modo do dia muda só a capacidade de hoje; os outros dias seguem com a cheia', async () => {
    dayEnergy.factorFor.mockResolvedValue(0.6);
    // 3 pomodoros (90 min) não cabem nos 60 min de hoje, mas cabem nos 100 min de amanhã
    tasks = [row('atrasada', '2026-01-01', { pomodorosPlanned: 3 })];
    const plan = await service.getPlan({ date: '2026-01-10', capacityMinutes: 100 });
    expect(plan).toMatchObject({ capacityMinutes: 60, baseCapacityMinutes: 100 });
    expect(plan.risks[0].suggestedDay).toBe('2026-01-11');
    expect(plan.blocks[0].pomodoros).toBe(2);
  });

  it('lê as configurações uma vez só, e sem elas o plano sai mesmo assim', async () => {
    tasks = [row('a', TODAY)];
    await service.getPlan(query());
    expect(settings.getSettings).toHaveBeenCalledTimes(1);
    settings.getSettings.mockRejectedValue(new Error('banco fora'));
    expect((await service.getPlan(query())).top.map((t) => t.task.id)).toEqual(['a']);
  });

  it('a semana leve encolhe também os outros dias dela', async () => {
    lightWeeks.accepted.mockResolvedValue({ from: '2026-01-10', to: '2026-01-12', factor: 0.7 });
    // 90 min não cabem nos 70 min da semana leve; cabem nos 100 min do dia 13
    tasks = [row('atrasada', '2026-01-01', { pomodorosPlanned: 3 })];
    const plan = await service.getPlan({ date: '2026-01-10', capacityMinutes: 100 });
    expect(plan).toMatchObject({ capacityMinutes: 70, baseCapacityMinutes: 100 });
    expect(plan.risks[0].suggestedDay).toBe('2026-01-13');
  });
});
