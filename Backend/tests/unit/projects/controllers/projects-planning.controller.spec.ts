import { Types } from 'mongoose';
import { ProjectsPlanningController } from '@src/projects/controllers/projects-planning.controller';

describe('ProjectsPlanningController', () => {
  let controller: ProjectsPlanningController;
  let mockProjectsService: any;
  let mockPlanningService: any;
  let mockMaterials: any;
  let mockTopics: any;

  const validProjId = new Types.ObjectId().toHexString();

  beforeEach(() => {
    mockProjectsService = {
      findOne: jest.fn().mockResolvedValue({ _id: validProjId, name: 'Proj 1' }),
      update: jest.fn().mockResolvedValue({ _id: validProjId }),
    };

    mockPlanningService = {
      startCatchball: jest.fn().mockResolvedValue({ questions: [] }),
      suggestAnswer: jest.fn().mockResolvedValue('Suggested answer text'),
      generateSmartObjective: jest.fn().mockResolvedValue({ specific: 'Build' }),
    };

    mockMaterials = { buildContext: jest.fn().mockResolvedValue({ text: '', used: null }) };
    mockTopics = { ensureTopics: jest.fn().mockResolvedValue(undefined) };

    controller = new ProjectsPlanningController(
      mockProjectsService,
      mockPlanningService,
      mockMaterials,
      mockTopics,
    );
  });

  it('should start Catchball planning with AI', async () => {
    const res = await controller.planProjectWithAI(validProjId, {} as any);
    expect(res).toBeDefined();
    expect(mockPlanningService.startCatchball).toHaveBeenCalled();
  });

  it('passes the materials context to the catchball questions', async () => {
    const used = { sources: [{ material: 'aula.pdf', kind: 'aula', page: 3 }], topics: [] };
    mockMaterials.buildContext.mockResolvedValueOnce({ text: 'MATERIAIS: busca em largura', used });
    const res = await controller.planProjectWithAI(validProjId, {
      projectName: 'IA',
      projectDescription: 'prova',
    } as any);
    expect(mockTopics.ensureTopics).toHaveBeenCalledWith(validProjId);
    expect(mockPlanningService.startCatchball).toHaveBeenCalledWith(
      expect.objectContaining({ materialsContext: 'MATERIAIS: busca em largura' }),
    );
    // e devolve o que entrou, para a tela mostrar
    expect(res.materialsUsed).toEqual(used);
  });

  it('should suggest answer for Catchball question', async () => {
    const res = await controller.suggestAnswer(validProjId, {} as any);
    expect(res.suggestedAnswer).toBe('Suggested answer text');
  });

  it('should refine objective into SMART format', async () => {
    const res = await controller.refineObjective(validProjId, {} as any);
    expect(res.nextPhase).toBe('wbs-generation');
    expect(mockProjectsService.update).toHaveBeenCalled();
  });
});
