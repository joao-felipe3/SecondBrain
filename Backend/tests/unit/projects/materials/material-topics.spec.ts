import { Types } from 'mongoose';
import { MaterialTopicsService } from '../../../../src/projects/services/materials/material-topics.service';
import { ProjectMaterialsService } from '../../../../src/projects/services/materials/project-materials.service';

const lean = <T>(value: T) => ({
  lean: () => Promise.resolve(value),
  sort: () => ({ lean: () => Promise.resolve(value) }),
});

function materialsWith(provas: { topics?: { name: string; count?: number }[] }[]) {
  const model = { find: jest.fn(() => lean(provas)) };
  return new ProjectMaterialsService(model as never, {} as never);
}

describe('ProjectMaterialsService.examTopics', () => {
  it('soma os tópicos entre provas e ordena do mais ao menos cobrado', async () => {
    const service = materialsWith([
      {
        topics: [
          { name: 'Busca em largura', count: 2 },
          { name: 'Lógica', count: 1 },
        ],
      },
      { topics: [{ name: 'busca em largura', count: 3 }, { name: 'Redes neurais' }] },
    ]);
    const topics = await service.examTopics(new Types.ObjectId().toHexString());
    expect(topics[0]).toEqual({ name: 'Busca em largura', count: 5 });
    expect(topics.map((t) => t.name)).toEqual(['Busca em largura', 'Lógica', 'Redes neurais']);
  });
});

describe('MaterialTopicsService', () => {
  const exam = { id: 'm1', name: 'prova-2023.pdf', text: 'Questão 1: busca em largura.' };

  function setup(response: string | Error) {
    const materials = {
      examsWithoutTopics: jest.fn().mockResolvedValue([exam]),
      saveTopics: jest.fn().mockResolvedValue(undefined),
    };
    const executor = {
      generateContent: jest.fn(() =>
        response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
      ),
    };
    return {
      materials,
      executor,
      service: new MaterialTopicsService(materials as never, executor as never),
    };
  }

  it('pede os tópicos à IA e guarda o resultado no material', async () => {
    const { service, materials, executor } = setup('{"topics":[{"name":"Busca em largura","count":2}]}');
    await service.ensureTopics('p1');
    expect(executor.generateContent).toHaveBeenCalledTimes(1);
    expect((executor.generateContent.mock.calls as unknown as string[][])[0][0]).toContain('<<<PROVA');
    expect(materials.saveTopics).toHaveBeenCalledWith('m1', [{ name: 'Busca em largura', count: 2 }]);
  });

  it('se a IA falha, não lança e não grava', async () => {
    const { service, materials } = setup(new Error('402'));
    await expect(service.ensureTopics('p1')).resolves.toBeUndefined();
    expect(materials.saveTopics).not.toHaveBeenCalled();
  });

  it('não chama a IA quando nenhuma prova está pendente', async () => {
    const { service, materials, executor } = setup('{}');
    materials.examsWithoutTopics.mockResolvedValueOnce([]);
    await service.ensureTopics('p1');
    expect(executor.generateContent).not.toHaveBeenCalled();
  });
});
