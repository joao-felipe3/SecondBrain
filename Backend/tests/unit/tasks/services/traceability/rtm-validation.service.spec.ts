import { ProjectProgress } from '@src/projects/schemas/project-progress.schema';
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { RTMValidationService } from '@src/tasks/services/traceability/rtm-validation.service';
import { Requirement as RequirementSchema } from '@src/tasks/schemas/requirement.schema';
import { ProjectWave } from '@src/projects/schemas/project-wave.schema';
import { TaskRepository } from '@src/tasks/repositories/task.repository';
import { InMemoryTaskRepository } from '../../../helpers/repositories';

describe('RTMValidationService', () => {
  let service: RTMValidationService;
  let requirements: Array<Record<string, unknown>>;
  let waves: Array<Record<string, unknown>>;
  let tasks: InMemoryTaskRepository;
  const validProjId = '507f1f77bcf86cd799439011';

  const leanModel = (data: () => unknown[]) => ({
    find: jest.fn(() => ({
      lean: () => Promise.resolve(data()),
      sort: () => ({ lean: () => Promise.resolve(data()) }),
    })),
  });

  beforeEach(async () => {
    // Objetivo > hábito > etapa > ação; a ação está no pacote "Ditados" (onda 3, futura)
    requirements = [
      { _id: 'r-obj', description: 'Obj', kind: 'objective' },
      { _id: 'r-hab', description: 'Hab', kind: 'habit', parentItemId: 'r-obj' },
      { _id: 'r-stg', description: 'Stg', kind: 'stage', parentItemId: 'r-hab' },
      { _id: 'r-act', description: 'Act', kind: 'action', parentItemId: 'r-stg', wbsNodeIds: ['p2'] },
      { _id: 'r-gap', description: 'Lacuna', kind: 'action', parentItemId: 'r-stg' },
    ];
    waves = [
      { waveNumber: 1, status: 'active', slices: [{ wbsNodeId: 'p1', status: 'detailed' }] },
      { waveNumber: 2, status: 'planned', slices: [] },
      { waveNumber: 3, status: 'planned', slices: [{ wbsNodeId: 'p2', status: 'planned' }] },
    ];
    tasks = new InMemoryTaskRepository();

    const requirementModel = {
      find: jest.fn(() => ({ sort: jest.fn(() => Promise.resolve(requirements)) })),
    };
    const nodes = [
      { _id: 'd1', name: 'Fundamentos', parentId: null, estimatedHours: 40 },
      { _id: 'p1', name: 'Pinyin', parentId: 'd1', estimatedHours: 20 },
      { _id: 'p2', name: 'Ditados', parentId: 'd1', estimatedHours: 20 },
    ];

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RTMValidationService,
        { provide: getModelToken(RequirementSchema.name), useValue: requirementModel },
        { provide: getModelToken('WBSNode'), useValue: leanModel(() => nodes) },
        { provide: getModelToken(ProjectWave.name), useValue: leanModel(() => waves) },
        { provide: TaskRepository, useValue: tasks },
        { provide: getModelToken(ProjectProgress.name), useValue: leanModel(() => []) },
      ],
    }).compile();

    service = module.get(RTMValidationService);
  });

  it('pacote em onda futura não é lacuna: só o item sem pacote fica fora do escopo', async () => {
    const result = await service.validateRTM(validProjId);

    expect(result.unmappedRequirements).toEqual(['r-gap']);
    // obj/hab/stg herdam o pacote da ação: 4 de 5 itens no escopo
    expect(result.coverage).toBe(80);
    expect(result.dueRequirements).toEqual([]);
  });

  it('onda no horizonte sem tarefas vira pendência de detalhamento', async () => {
    requirements[3].wbsNodeIds = ['p1'];
    waves[0].slices = [{ wbsNodeId: 'p1', status: 'planned' }];

    const result = await service.validateRTM(validProjId);

    expect(result.dueRequirements).toContain('r-act');
    expect(result.risks.some((r) => r.includes('Onda(s) 1'))).toBe(true);
  });

  it('sem itens da jornada', async () => {
    requirements = [];
    const result = await service.validateRTM(validProjId);
    expect(result.isValid).toBe(false);
    expect(result.coverage).toBe(0);
  });

  it('erro ao validar vira risco, sem lançar', async () => {
    const broken = await Test.createTestingModule({
      providers: [
        RTMValidationService,
        {
          provide: getModelToken(RequirementSchema.name),
          useValue: { find: () => ({ sort: () => Promise.reject(new Error('DB fora')) }) },
        },
        { provide: getModelToken('WBSNode'), useValue: leanModel(() => []) },
        { provide: getModelToken(ProjectWave.name), useValue: leanModel(() => []) },
        { provide: TaskRepository, useValue: new InMemoryTaskRepository() },
        { provide: getModelToken(ProjectProgress.name), useValue: leanModel(() => []) },
      ],
    }).compile();
    const result = await broken.get(RTMValidationService).validateRTM(validProjId);
    expect(result.risks[0]).toContain('DB fora');
  });
});
