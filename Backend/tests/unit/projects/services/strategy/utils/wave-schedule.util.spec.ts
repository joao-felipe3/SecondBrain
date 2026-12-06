import { Types } from 'mongoose';
import {
  buildWaveSchedule,
  type ScheduleWaveInput,
} from '@src/projects/services/strategy/utils/wave-schedule.util';
import { PaceService } from '@src/projects/services/strategy/pace.service';
import { InMemoryProjectRepository } from '../../../../helpers/repositories';

const d = (iso: string) => new Date(`${iso}T12:00:00.000Z`);

const slice = (over: Partial<ScheduleWaveInput['slices'][number]> = {}) => ({
  packageName: 'Domínio do Pinyin',
  goal: 'Tons e iniciais',
  hours: 13.5,
  sliceIndex: 1,
  sliceCount: 3,
  status: 'planned' as const,
  taskIds: [] as string[],
  ...over,
});

const waves: ScheduleWaveInput[] = [
  {
    waveNumber: 1,
    startDate: d('2026-10-01'),
    endDate: d('2026-10-28'),
    status: 'completed',
    taskIds: ['t0'],
    slices: [slice({ status: 'detailed', taskIds: ['t0'], hours: 10 })],
  },
  {
    waveNumber: 2,
    startDate: d('2026-10-28'),
    endDate: d('2026-12-10'),
    status: 'active',
    taskIds: ['t1', 't2'],
    slices: [
      slice({ status: 'detailed', taskIds: ['t1', 't2'], sliceIndex: 2 }),
      slice({ packageName: 'Proficiência Básica', goal: 'Apresentação', hours: 12.5, sliceCount: 1 }),
    ],
  },
  {
    waveNumber: 3,
    startDate: d('2026-12-10'),
    endDate: d('2027-01-20'),
    status: 'planned',
    taskIds: [],
    slices: [slice({ hours: 20 })],
  },
];

const tasks = [
  { id: 't0', hours: 10, isConcluded: true },
  { id: 't1', hours: 2, isConcluded: true },
  { id: 't2', hours: 1.5, isConcluded: false },
];

describe('buildWaveSchedule', () => {
  it('estado, horas e progresso por onda', () => {
    const s = buildWaveSchedule({
      now: d('2026-11-28'),
      waves,
      tasks,
      deadline: d('2030-06-30'),
      milestone: null,
      finishPlanned: d('2029-11-08'),
      finishActual: d('2030-10-02'),
    });

    expect(s.waves.map((w) => w.state)).toEqual(['completed', 'current', 'future']);
    expect(s.waves[1]).toMatchObject({
      hours: 26,
      doneHours: 2,
      taskCount: 2,
      doneCount: 1,
      detailed: true,
      packages: ['Domínio do Pinyin', 'Proficiência Básica'],
    });
    expect(s.waves[2]).toMatchObject({ hours: 20, detailed: false, taskCount: 0 });
  });

  it('marcos: hoje, prazo, término planejado e real; o intervalo cobre tudo', () => {
    const s = buildWaveSchedule({
      now: d('2026-11-28'),
      waves,
      tasks,
      deadline: d('2030-06-30'),
      milestone: d('2028-01-31'),
      finishPlanned: d('2029-11-08'),
      finishActual: d('2030-10-02'),
    });
    expect(s.markers.map((m) => m.kind)).toEqual([
      'today',
      'deadline',
      'milestone',
      'finish_planned',
      'finish_actual',
    ]);
    expect(s.range).toEqual({
      start: d('2026-10-01').toISOString(),
      end: d('2030-10-02').toISOString(),
    });
  });

  it('a data pedida igual ao prazo não vira marco extra', () => {
    const s = buildWaveSchedule({
      now: d('2026-11-28'),
      waves,
      tasks,
      deadline: d('2030-06-30'),
      milestone: d('2030-06-30'),
      finishPlanned: null,
      finishActual: null,
    });
    expect(s.markers.map((m) => m.kind)).toEqual(['today', 'deadline']);
  });

  it('a onda atual vem aberta em fatias com progresso', () => {
    const s = buildWaveSchedule({
      now: d('2026-11-28'),
      waves,
      tasks,
      deadline: null,
      milestone: null,
      finishPlanned: null,
      finishActual: null,
    });
    expect(s.current?.waveNumber).toBe(2);
    expect(s.current?.slices).toEqual([
      {
        packageName: 'Domínio do Pinyin',
        goal: 'Tons e iniciais',
        hours: 13.5,
        part: '2/3',
        detailed: true,
        taskCount: 2,
        doneCount: 1,
      },
      {
        packageName: 'Proficiência Básica',
        goal: 'Apresentação',
        hours: 12.5,
        part: '',
        detailed: false,
        taskCount: 0,
        doneCount: 0,
      },
    ]);
  });

  it('sem ondas: sem intervalo nem onda atual', () => {
    const s = buildWaveSchedule({
      now: d('2026-11-28'),
      waves: [],
      tasks: [],
      deadline: null,
      milestone: null,
      finishPlanned: null,
      finishActual: null,
    });
    expect(s).toMatchObject({ range: null, waves: [], current: null });
  });

  it('onda antiga sem fatias usa as horas das tarefas', () => {
    const s = buildWaveSchedule({
      now: d('2026-11-28'),
      waves: [{ ...waves[1], slices: [], taskIds: ['t1', 't2'] }],
      tasks,
      deadline: null,
      milestone: null,
      finishPlanned: null,
      finishActual: null,
    });
    expect(s.waves[0]).toMatchObject({ hours: 3.5, detailed: true });
  });
});

describe('PaceService.getSchedule', () => {
  const lean = (data: unknown) => ({
    lean: () => Promise.resolve(data),
    sort: () => ({ lean: () => Promise.resolve(data) }),
  });

  it('usa a previsão do ritmo para os marcos e a data pedida do SMART quando o prazo foi ajustado', async () => {
    const projectId = new Types.ObjectId().toHexString();
    const project = {
      smartObjective: {
        weeklyHours: 10,
        deadline: new Date('2030-06-30T12:00:00Z'),
        requestedDeadline: new Date('2028-01-31T12:00:00Z'),
        deadlineAdjusted: true,
      },
    };
    const service = new PaceService(
      (() => {
        const projects = new InMemoryProjectRepository();
        projects.seed({ ...project, id: projectId });
        return projects;
      })(),
      { find: () => lean([{ _id: 'p1', name: 'P1', estimatedHours: 40 }]) } as any,
      {
        find: () =>
          lean([
            {
              waveNumber: 1,
              status: 'active',
              startDate: new Date('2026-11-01T12:00:00Z'),
              endDate: new Date('2026-12-01T12:00:00Z'),
              taskIds: ['t1'],
              slices: [],
            },
          ]),
      } as any,
      { find: () => lean([]) } as any,
      {
        findByProjectId: jest
          .fn()
          .mockResolvedValue([{ id: 't1', name: 'T', isConcluded: true, pomodorosPlanned: 4 }]),
      } as any,
      { getDependencies: jest.fn().mockResolvedValue([]) } as any,
    );

    const schedule = await service.getSchedule(projectId, new Date('2026-11-28T12:00:00Z'));

    expect(schedule.current).toMatchObject({ waveNumber: 1, doneHours: 2, hours: 2 });
    const kinds = schedule.markers.map((m) => m.kind);
    expect(kinds).toEqual(expect.arrayContaining(['today', 'deadline', 'milestone', 'finish_planned']));
    expect(schedule.markers.find((m) => m.kind === 'milestone')?.date).toContain('2028-01-31');
  });
});
