import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { buildYearlyPlan, splitByYear } from '@src/projects/services/strategy/utils/yearly-plan.util';
import { PaceService } from '@src/projects/services/strategy/pace.service';
import { InMemoryProjectRepository } from '../../../../helpers/repositories';

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe('splitByYear', () => {
  it('divide o intervalo pelos dias em cada ano', () => {
    const share = splitByYear(d('2026-12-01'), d('2027-01-31'));
    expect([...share.keys()]).toEqual([2026, 2027]);
    expect(share.get(2026)! + share.get(2027)!).toBeCloseTo(1, 6);
    expect(share.get(2026)).toBeCloseTo(31 / 61, 6);
  });

  it('intervalo dentro de um ano fica inteiro nele', () => {
    expect([...splitByYear(d('2027-03-01'), d('2027-04-01'))]).toEqual([[2027, 1]]);
  });
});

describe('buildYearlyPlan', () => {
  const waves = [
    {
      waveNumber: 1,
      startDate: d('2026-11-01'),
      endDate: d('2026-12-01'),
      slices: [{ packageName: 'Pinyin', hours: 20 }],
    },
    {
      // atravessa a virada: metade das horas em cada ano (dias iguais)
      waveNumber: 2,
      startDate: d('2026-12-01'),
      endDate: d('2027-01-31'),
      slices: [
        { packageName: 'Pinyin', hours: 30.5 },
        { packageName: 'Vocabulário', hours: 30.5 },
      ],
    },
    {
      waveNumber: 3,
      startDate: d('2028-02-01'),
      endDate: d('2028-03-01'),
      slices: [{ packageName: 'Simulados', hours: 10 }],
    },
  ];

  const plan = buildYearlyPlan({
    now: d('2026-11-28'),
    waves,
    progress: [
      { date: d('2026-11-10'), hours: 3 },
      { date: d('2026-11-20'), hours: 2 },
      { date: d('2025-12-01'), hours: 0 },
    ],
    milestones: [
      { date: d('2028-01-31'), label: 'Data pedida (marco)' },
      { date: d('2030-06-30'), label: 'Prazo final do objetivo' },
    ],
    goals: [
      { year: 2027, goal: 'Passar no HSK 2' },
      { year: 2026, goal: '   ' },
    ],
  });

  it('um ano por linha, do primeiro ao do prazo, com estado', () => {
    expect(plan.map((y) => y.year)).toEqual([2026, 2027, 2028, 2030]);
    expect(plan.map((y) => y.state)).toEqual(['current', 'future', 'future', 'future']);
  });

  it('horas por ano batem com a soma das ondas', () => {
    const total = plan.reduce((s, y) => s + y.plannedHours, 0);
    expect(total).toBeCloseTo(20 + 61 + 10, 0);
    const y2026 = plan[0];
    expect(y2026.plannedHours).toBeCloseTo(20 + 61 * (31 / 61), 0);
    expect(y2026.waveNumbers).toEqual([1, 2]);
    expect(y2026.doneHours).toBe(5);
    expect(y2026.packages[0]).toMatchObject({ name: 'Pinyin' });
  });

  it('marco no ano certo e meta escrita (vazia é ignorada)', () => {
    const y2028 = plan.find((y) => y.year === 2028)!;
    expect(y2028.milestones).toEqual([
      { date: d('2028-01-31').toISOString(), label: 'Data pedida (marco)' },
    ]);
    expect(plan.find((y) => y.year === 2027)!.goal).toBe('Passar no HSK 2');
    expect(plan[0].goal).toBeNull();
    expect(plan.find((y) => y.year === 2030)!.plannedHours).toBe(0);
  });
});

describe('PaceService: metas por ano', () => {
  const projectId = new Types.ObjectId().toHexString();
  const lean = (data: unknown) => ({
    lean: () => Promise.resolve(data),
    sort: () => ({ lean: () => Promise.resolve(data) }),
  });

  function setup(project: Record<string, unknown>) {
    const projects = new InMemoryProjectRepository();
    projects.seed({ ...project, id: projectId });
    const service = new PaceService(
      projects,
      {} as any,
      {
        find: () =>
          lean([
            {
              waveNumber: 1,
              startDate: d('2026-11-01'),
              endDate: d('2026-12-01'),
              slices: [{ packageName: 'Pinyin', hours: 10 }],
            },
          ]),
      } as any,
      { find: () => lean([{ date: d('2026-11-10'), completedHours: 2 }]) } as any,
      {} as any,
      {} as any,
    );
    return { service, projects };
  }

  it('monta o plano com prazo, data pedida e metas do projeto', async () => {
    const { service } = setup({
      smartObjective: {
        deadline: d('2030-06-30'),
        requestedDeadline: d('2028-01-31'),
        deadlineAdjusted: true,
      },
      yearlyGoals: [{ year: 2026, goal: 'Dominar o Pinyin' }],
    });
    const plan = await service.getYearlyPlan(projectId, d('2026-11-28'));
    expect(plan[0]).toMatchObject({
      year: 2026,
      goal: 'Dominar o Pinyin',
      plannedHours: 10,
      doneHours: 2,
    });
    expect(plan.map((y) => y.year)).toEqual([2026, 2028, 2030]);
  });

  it('gravar a meta troca a do ano; texto vazio só apaga', async () => {
    const { service, projects } = setup({
      yearlyGoals: [
        { year: 2027, goal: 'Antiga' },
        { year: 2028, goal: 'Outra' },
      ],
    });
    await service.setYearlyGoal(projectId, 2027, '  Passar no HSK 2 ');
    expect(projects.get(projectId)?.yearlyGoals).toEqual([
      { year: 2028, goal: 'Outra' },
      { year: 2027, goal: 'Passar no HSK 2' },
    ]);

    await service.setYearlyGoal(projectId, 2027, '');
    expect(projects.get(projectId)?.yearlyGoals).toEqual([{ year: 2028, goal: 'Outra' }]);
  });

  it('projeto que não existe -> 404', async () => {
    const { service } = setup({});
    await expect(service.setYearlyGoal(new Types.ObjectId().toHexString(), 2027, 'x')).rejects.toThrow(
      'Projeto não encontrado',
    );
  });

  it('ano inválido → 400', async () => {
    const { service } = setup({});
    await expect(service.setYearlyGoal(projectId, 99, 'x')).rejects.toThrow(BadRequestException);
  });
});
