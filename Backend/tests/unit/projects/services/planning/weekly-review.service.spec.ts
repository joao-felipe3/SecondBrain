import { WeeklyReviewService } from '@src/projects/services/planning/weekly-review.service';

const TODAY = '2026-12-03';
const at = (day: string, hour = 15) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00.000Z`);
const oid = (n: number) => String(n).padStart(24, '0');

const finder = (rows: () => unknown[]) =>
  jest.fn().mockImplementation(() => {
    const chain: any = { lean: () => chain, exec: () => Promise.resolve(rows()) };
    return chain;
  });

describe('WeeklyReviewService', () => {
  let service: WeeklyReviewService;
  let done: any[];
  let sessions: any[];
  let projects: any[];
  let taskRows: any[];
  let taskFind: jest.Mock;
  let sessionFind: jest.Mock;
  let getOverview: jest.Mock;

  const forecast = (extra: Record<string, unknown> = {}) => ({
    forecast: {
      status: 'on_track',
      deadline: '2027-06-30T00:00:00.000Z',
      remainingHours: 80,
      weeklyPlanned: 10,
      weeklyActual: 6,
      requiredWeekly: 8,
      finishAtActualPace: null,
      slackWeeksActual: 1,
      currentWave: null,
      ...extra,
    },
  });

  beforeEach(() => {
    done = [];
    sessions = [];
    taskRows = [];
    projects = [
      { _id: oid(1), name: 'Chinês', color: '#aa0000' },
      { _id: oid(2), name: 'Cotidiano', color: '#8a6d3b', kind: 'routine' },
    ];
    // o mesmo `find` do modelo de tarefas atende as feitas (com $or) e os projetos das sessões (com _id)
    taskFind = jest.fn().mockImplementation((filter: Record<string, unknown>) => {
      const chain: any = {
        lean: () => chain,
        exec: () => Promise.resolve('$or' in filter ? done : taskRows),
      };
      return chain;
    });
    sessionFind = finder(() => sessions);
    getOverview = jest.fn().mockResolvedValue(forecast());
    service = new WeeklyReviewService(
      { find: taskFind } as any,
      { find: finder(() => projects) } as any,
      { find: sessionFind } as any,
      { getOverview } as any,
    );
  });

  const query = (extra: Record<string, unknown> = {}) => ({
    date: TODAY,
    tzOffsetMinutes: 180,
    ...extra,
  });

  it('pede só o que está na semana, pela meia-noite local do cliente', async () => {
    await service.getSummary(query({ userId: 'ana' }));
    const doneFilter = taskFind.mock.calls[0]![0];
    expect(doneFilter.statusUpdatedAt.$gte).toEqual(new Date('2026-11-27T03:00:00.000Z'));
    expect(doneFilter.statusUpdatedAt.$lt).toEqual(new Date('2026-12-04T03:00:00.000Z'));
    expect(sessionFind.mock.calls[0]![0]).toMatchObject({ userId: 'ana' });
  });

  it('retrospectiva: tarefas feitas e foco por projeto (a tarefa da sessão dá o projeto)', async () => {
    done = [{ _id: oid(10), name: 'Ler cap. 1', project: oid(1), statusUpdatedAt: at('2026-12-02') }];
    sessions = [
      {
        taskId: oid(11),
        kind: 'focus',
        actualSeconds: 1500,
        completed: true,
        startedAt: at('2026-12-01'),
      },
      {
        taskId: oid(11),
        kind: 'focus',
        actualSeconds: 600,
        completed: false,
        startedAt: at('2026-12-02'),
      },
    ];
    taskRows = [{ _id: oid(11), project: oid(1) }];
    const { retrospective } = await service.getSummary(query());
    expect(retrospective).toMatchObject({
      completedCount: 1,
      pomodoros: 1,
      interrupted: 1,
      focusMinutes: 35,
    });
    expect(retrospective.byProject).toEqual([
      expect.objectContaining({ projectId: oid(1), name: 'Chinês', focusMinutes: 35, tasksDone: 1 }),
    ]);
  });

  it('ritmo: um por projeto com meta (o Cotidiano fica de fora), com as horas da semana contra a meta', async () => {
    sessions = [
      {
        taskId: oid(11),
        kind: 'focus',
        actualSeconds: 3600 * 5,
        completed: true,
        startedAt: at('2026-12-01'),
      },
    ];
    taskRows = [{ _id: oid(11), project: oid(1) }];
    const { projects: rhythm } = await service.getSummary(query());
    expect(getOverview).toHaveBeenCalledTimes(1);
    expect(getOverview).toHaveBeenCalledWith(oid(1));
    expect(rhythm).toHaveLength(1);
    expect(rhythm[0]).toMatchObject({
      projectId: oid(1),
      name: 'Chinês',
      status: 'on_track',
      weeklyPlanned: 10,
      hoursThisWeek: 5,
      goalProgress: 0.5,
    });
  });

  it('projeto sem dados de ritmo (erro) fica de fora e os outros seguem', async () => {
    projects = [
      { _id: oid(1), name: 'A' },
      { _id: oid(3), name: 'B' },
    ];
    getOverview
      .mockRejectedValueOnce(new Error('sem WBS'))
      .mockResolvedValueOnce(forecast({ status: 'late', requiredWeekly: 14 }));
    const { projects: rhythm } = await service.getSummary(query());
    expect(rhythm.map((p) => p.name)).toEqual(['B']);
    expect(rhythm[0]!.advice).toContain('14 h por semana');
  });

  it('atraso da onda atual vem do previsto', async () => {
    getOverview.mockResolvedValue(
      forecast({ currentWave: { waveNumber: 2, endDate: '2026-12-10', delayDays: 4 } }),
    );
    const { projects: rhythm } = await service.getSummary(query());
    expect(rhythm[0]!.currentWaveDelayDays).toBe(4);
    expect(rhythm[0]!.advice).toContain('4 dias atrasada');
  });

  it('semana vazia devolve zeros e não consulta tarefas das sessões', async () => {
    const { retrospective } = await service.getSummary(query());
    expect(retrospective).toMatchObject({ completedCount: 0, focusMinutes: 0, byProject: [] });
    expect(taskFind).toHaveBeenCalledTimes(1); // só as concluídas
  });

  it('id de tarefa inválido na sessão não derruba a consulta', async () => {
    sessions = [
      {
        taskId: 'lixo',
        kind: 'focus',
        actualSeconds: 600,
        completed: true,
        startedAt: at('2026-12-01'),
      },
    ];
    const { retrospective } = await service.getSummary(query());
    expect(retrospective.byProject[0]).toMatchObject({ name: 'Sem projeto', focusMinutes: 10 });
  });
});
