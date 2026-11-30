import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { WbsPersistenceService } from '../../../../../src/projects/services/wbs/core/wbs-persistence.service';
import { CacheService } from '../../../../../src/projects/services/wbs/shared/cache.service';

describe('WbsPersistenceService', () => {
  let service: WbsPersistenceService;
  let wbsNodeModelMock: any;
  let cacheServiceMock: any;

  beforeEach(async () => {
    wbsNodeModelMock = jest.fn().mockImplementation((dto) => ({
      ...dto,
      _id: 'node-1',
      save: jest.fn().mockResolvedValue({ ...dto, _id: 'node-1' }),
    }));

    wbsNodeModelMock.deleteMany = jest.fn().mockResolvedValue({ deletedCount: 0 });

    wbsNodeModelMock.findOne = jest.fn().mockImplementation((filter) => ({
      exec: jest.fn().mockImplementation(() => {
        const doc: any = { _id: filter._id.$eq };
        doc.set = jest.fn((fields) => Object.assign(doc, fields));
        doc.save = jest.fn().mockImplementation(() => Promise.resolve(doc));
        return Promise.resolve(doc);
      }),
    }));

    wbsNodeModelMock.find = jest.fn().mockReturnValue({
      lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue([{ _id: 'existing-1' }]) }),
      sort: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue([
          { _id: 'node-1', name: 'Root Node', level: 1, estimatedHours: 40, parentId: null, order: 1 },
          {
            _id: 'node-2',
            name: 'Child Node',
            level: 2,
            estimatedHours: 40,
            parentId: 'node-1',
            order: 1,
          },
        ]),
      }),
      exec: jest.fn().mockResolvedValue([
        {
          _id: 'node-1',
          name: 'Root Node',
          level: 1,
          estimatedHours: 40,
          parentId: null,
          order: 1,
          save: jest.fn().mockResolvedValue({}),
        },
        {
          _id: 'node-2',
          name: 'Child Node',
          level: 2,
          estimatedHours: 40,
          parentId: 'node-1',
          order: 1,
          save: jest.fn().mockResolvedValue({}),
        },
      ]),
    });

    cacheServiceMock = {
      clearForProject: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WbsPersistenceService,
        { provide: getModelToken('WBSNode'), useValue: wbsNodeModelMock },
        { provide: CacheService, useValue: cacheServiceMock },
      ],
    }).compile();

    service = module.get<WbsPersistenceService>(WbsPersistenceService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('save', () => {
    it('deve salvar nós da WBS recursivamente e limpar o cache', async () => {
      const nodes: any[] = [
        {
          name: 'Fase 1',
          estimatedHours: 40,
          children: [{ name: 'Subfase 1.1', estimatedHours: 40 }],
        },
      ];

      const result = await service.save('p-1', nodes);

      expect(result).toBeDefined();
      expect(cacheServiceMock.clearForProject).toHaveBeenCalledWith('p-1');
    });

    it('substitui a WBS anterior: remove só os nós do projeto que não foram recém-salvos', async () => {
      const nodes: any[] = [{ name: 'Fase 1', estimatedHours: 40 }];

      await service.save('p-1', nodes);

      // Os nós novos têm _id 'node-1' no mock; qualquer outro nó do projeto é removido
      expect(wbsNodeModelMock.deleteMany).toHaveBeenCalledWith({
        projectId: 'p-1',
        _id: { $nin: ['node-1'] },
      });
    });

    it('mantém o _id dos nós que já existem no projeto (ondas e tarefas referenciam esse id)', async () => {
      const result = await service.save('p-1', [
        { _id: 'existing-1', name: 'Pacote mantido', estimatedHours: 20 },
        { _id: 'de-outro-projeto', name: 'Pacote novo', estimatedHours: 10 },
      ] as any);

      expect(wbsNodeModelMock.findOne).toHaveBeenCalledTimes(1);
      expect(wbsNodeModelMock.findOne.mock.calls[0][0]).toEqual({
        _id: { $eq: 'existing-1' },
        projectId: { $eq: 'p-1' },
      });
      expect(String(result[0]._id)).toBe('existing-1');
      expect(result[0]).toMatchObject({ name: 'Pacote mantido', estimatedHours: 20 });
      expect(result[0].save).toHaveBeenCalled();
      // id desconhecido vira um nó novo
      expect(String(result[1]._id)).toBe('node-1');
      expect(wbsNodeModelMock.deleteMany).toHaveBeenCalledWith({
        projectId: 'p-1',
        _id: { $nin: ['existing-1', 'node-1'] },
      });
    });

    it('não remove nada antes da inserção: falha no meio mantém a WBS anterior', async () => {
      wbsNodeModelMock.mockImplementationOnce(() => ({
        save: jest.fn().mockRejectedValue(new Error('falha de gravação')),
      }));

      await expect(
        service.save('p-1', [{ name: 'Fase 1', level: 1, estimatedHours: 40 }]),
      ).rejects.toThrow('falha de gravação');
      expect(wbsNodeModelMock.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe('get', () => {
    it('deve montar a árvore de nós WBS a partir dos dados do banco', async () => {
      const tree = await service.get('p-1');

      expect(tree).toHaveLength(1);
      expect(tree[0].name).toBe('Root Node');
      expect(tree[0].children).toHaveLength(1);
      expect(tree[0].children![0].name).toBe('Child Node');
    });
  });

  describe('calculateTotalHours', () => {
    it('deve somar horas estimadas de todas as folhas', () => {
      const nodes: any[] = [
        {
          name: 'Parent',
          children: [
            { name: 'Leaf 1', estimatedHours: 10 },
            { name: 'Leaf 2', estimatedHours: 20 },
          ],
        },
      ];

      const total = service.calculateTotalHours(nodes);
      expect(total).toBe(30);
    });
  });
});
