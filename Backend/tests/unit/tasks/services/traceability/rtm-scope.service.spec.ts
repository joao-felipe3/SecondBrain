import { RTMScopeService } from '@src/tasks/services/traceability/rtm-scope.service';

describe('RTMScopeService', () => {
  const projectId = '507f1f77bcf86cd799439011';
  let requirementModel: any;
  let wbsNodeModel: any;
  let gemini: { generateContent: jest.Mock };
  let validation: any;
  let service: RTMScopeService;
  const items = [
    { _id: 'r1', kind: 'action', description: 'Ditado de tons' },
    { _id: 'r2', kind: 'action', description: 'Simulado HSK 3' },
  ];
  const nodes = [
    { _id: 'd1', name: 'Fundamentos', parentId: null, level: 1, estimatedHours: 20 },
    { _id: 'p1', name: 'Pinyin', parentId: 'd1', level: 2, estimatedHours: 20, order: 1 },
  ];

  beforeEach(() => {
    requirementModel = {
      find: jest.fn(() => ({ lean: () => Promise.resolve(items) })),
      updateOne: jest.fn().mockResolvedValue({ matchedCount: 1 }),
      updateMany: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    };
    wbsNodeModel = {
      find: jest.fn(() => ({ lean: () => Promise.resolve(nodes) })),
      create: jest.fn().mockResolvedValue({ _id: 'novo' }),
      updateOne: jest.fn().mockResolvedValue({}),
    };
    gemini = { generateContent: jest.fn() };
    validation = {
      fetchPackages: jest
        .fn()
        .mockResolvedValue([
          { id: 'p1', name: 'Pinyin', path: 'Fundamentos > Pinyin', estimatedHours: 20 },
        ]),
      validateRTM: jest
        .fn()
        .mockResolvedValue({ coverage: 50, unmappedRequirements: ['r2'], risks: [] }),
    };
    service = new RTMScopeService(requirementModel, wbsNodeModel, gemini as any, validation);
  });

  it('linkToWbs: vincula só pacotes existentes e ignora ids inventados', async () => {
    gemini.generateContent.mockResolvedValue(
      JSON.stringify([
        { itemId: 'r1', packageIds: ['p1', 'inventado'] },
        { itemId: 'r2', packageIds: [] },
      ]),
    );

    const result = await service.linkToWbs(projectId);

    expect(result.linkedItems).toBe(1);
    expect(requirementModel.updateOne).toHaveBeenCalledWith(
      { _id: 'r1', projectId },
      { $addToSet: { wbsNodeIds: { $each: ['p1'] } } },
    );
  });

  it('linkToWbs: sem WBS não chama a IA', async () => {
    validation.fetchPackages.mockResolvedValue([]);
    const result = await service.linkToWbs(projectId);
    expect(result.success).toBe(false);
    expect(gemini.generateContent).not.toHaveBeenCalled();
  });

  it('createMissingPackages: cria pacote 8/80 sob a entrega, soma horas nos pais e vincula o item', async () => {
    gemini.generateContent.mockResolvedValue(
      JSON.stringify([
        {
          deliverableId: 'd1',
          name: 'Simulados HSK',
          description: 'x',
          estimatedHours: 200,
          itemIds: ['r2'],
        },
        { deliverableId: 'd1', name: 'Pinyin', estimatedHours: 10, itemIds: ['r2'] },
        { deliverableId: 'nao-existe', name: 'Outro', estimatedHours: 10, itemIds: ['r2'] },
      ]),
    );

    const result = await service.createMissingPackages(projectId);

    expect(result.createdPackages).toBe(1);
    expect(wbsNodeModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Simulados HSK',
        parentId: 'd1',
        level: 2,
        estimatedHours: 80,
        order: 2,
      }),
    );
    expect(wbsNodeModel.updateOne).toHaveBeenCalledWith({ _id: 'd1' }, { $inc: { estimatedHours: 80 } });
    expect(requirementModel.updateMany).toHaveBeenCalledWith(
      { _id: { $in: ['r2'] }, projectId },
      { $addToSet: { wbsNodeIds: 'novo' } },
    );
    expect(result.message).toContain('Replaneje as ondas');
  });

  it('createMissingPackages: nada a fazer quando tudo está no escopo', async () => {
    validation.validateRTM.mockResolvedValue({ coverage: 100, unmappedRequirements: [], risks: [] });
    const result = await service.createMissingPackages(projectId);
    expect(result.createdPackages).toBe(0);
    expect(gemini.generateContent).not.toHaveBeenCalled();
  });

  it('setPackages: remove duplicados e vazios', async () => {
    await service.setPackages('r1', ['p1', 'p1', '']);
    expect(requirementModel.updateOne).toHaveBeenCalledWith(
      { _id: 'r1' },
      { $set: { wbsNodeIds: ['p1'] } },
    );
  });
});
