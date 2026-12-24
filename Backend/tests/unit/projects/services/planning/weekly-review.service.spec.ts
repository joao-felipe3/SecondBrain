import { WeeklyReviewService } from '@src/projects/services/planning/weekly-review.service';
import { InMemoryProjectRepository, InMemoryTaskRepository } from '../../../helpers/repositories';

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
  let sessions: any[];
  let tasks: InMemoryTaskRepository;
  let projects: InMemoryProjectRepository;
  let taskFind: jest.SpyInstance;
  let sessionFind: jest.Mock;
  let getOverviews: jest.Mock;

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
    sessions = [];
    tasks = new InMemoryTaskRepository();
    projects = new InMemoryProjectRepository();
    projects.seed(
      { id: oid(1), name: 'Chinês', color: '#aa0000' },
      { id: oid(2), name: 'Cotidiano', color: '#8a6d3b', kind: 'routine' },
    );
    taskFind = jest.spyOn(tasks, 'find');
    sessionFind = finder(() => sessions);
    getOverviews = jest.fn(async (rows: unknown[]) => rows.map(() => forecast()));
    service = new WeeklyReviewService(
      tasks,
      projects,
      { find: sessionFind } as any,
      { getOverviews } as any,
    );
  });

  const query = (extra: Record<string, unknown> = {}) => ({
    date: TODAY,
    tzOffsetMinutes: 180,
    ...extra,
  });

  it('pede só o que está na semana, pela meia-noite local do cliente', async () => {
    await service.getSummary(query({ userId: 'ana' }));
    expect(taskFind.mock.calls[0]![0]).toEqual({
      finishedBetween: {
        from: new Date('2026-11-27T03:00:00.000Z'),
        to: new Date('2026-12-04T03:00:00.000Z'),
      },
    });
    expect(sessionFind.mock.calls[0]![0]).toMatchObject({ userId: 'ana' });
  });

  it('retrospectiva: tarefas feitas e foco por projeto (a tarefa da sessão dá o projeto)', async () => {
    tasks.seed(
      {
        id: oid(10),
        name: 'Ler cap. 1',
        project: oid(1),
        status: 'done',
        statusUpdatedAt: at('2026-12-02'),
      },
      // feita fora da semana: não conta
      { name: 'Antiga', project: oid(1), status: 'done', statusUpdatedAt: at('2026-11-20') },
      { id: oid(11), project: oid(1) },
    );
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
    tasks.seed({ id: oid(11), project: oid(1) });
    const { projects: rhythm } = await service.getSummary(query());
    expect(getOverviews).toHaveBeenCalledTimes(1);
    expect(getOverviews).toHaveBeenCalledWith([expect.objectContaining({ id: oid(1) })]);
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

  it('projeto sem dados de ritmo fica de fora e os outros seguem', async () => {
    projects.rows.clear();
    projects.seed({ id: oid(1), name: 'A' }, { id: oid(3), name: 'B' });
    getOverviews.mockResolvedValue([null, forecast({ status: 'late', requiredWeekly: 14 })]);
    const { projects: rhythm } = await service.getSummary(query());
    expect(rhythm.map((p) => p.name)).toEqual(['B']);
    expect(rhythm[0].advice).toContain('14 h por semana');
  });

  it('atraso da onda atual vem do previsto', async () => {
    getOverviews.mockResolvedValue([
      forecast({ currentWave: { waveNumber: 2, endDate: '2026-12-10', delayDays: 4 } }),
    ]);
    const { projects: rhythm } = await service.getSummary(query());
    expect(rhythm[0].currentWaveDelayDays).toBe(4);
    expect(rhythm[0].advice).toContain('4 dias atrasada');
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
