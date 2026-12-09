import { Types } from 'mongoose';
import {
  MAX_MATERIALS_PER_PROJECT,
  MAX_WEB_SOURCES_PER_PROJECT,
  ProjectMaterialsService,
} from '../../../../src/projects/services/materials/project-materials.service';

const pid = new Types.ObjectId().toHexString();
const file = (name: string, text: string) => ({
  originalname: name,
  mimetype: 'text/plain',
  size: text.length,
  buffer: Buffer.from(text),
});

function setup(count = 0) {
  const materials = {
    countDocuments: jest.fn().mockResolvedValue(count),
    findOne: jest.fn(() => ({ lean: () => Promise.resolve(null) })),
    create: jest.fn((doc: Record<string, unknown>) =>
      Promise.resolve({ _id: new Types.ObjectId(), ...doc }),
    ),
    findOneAndDelete: jest.fn(),
    deleteOne: jest.fn().mockResolvedValue({}),
  };
  const chunks = {
    insertMany: jest.fn().mockResolvedValue([]),
    deleteMany: jest.fn().mockResolvedValue({}),
  };
  const service = new ProjectMaterialsService(materials as never, chunks as never);
  return { service, materials, chunks };
}

describe('ProjectMaterialsService', () => {
  it('indexa um material e grava os trechos com a página', async () => {
    const { service, chunks } = setup();
    const m = await service.add(pid, file('aula.md', 'Busca em largura'), 'aula');
    expect(m.status).toBe('indexado');
    expect(chunks.insertMany.mock.calls[0][0][0]).toMatchObject({ page: 1, text: 'Busca em largura' });
  });

  it('marca como erro o formato desconhecido, sem gravar trechos', async () => {
    const { service, chunks } = setup();
    const m = await service.add(pid, file('a.exe', 'MZ'), 'outro');
    expect(m.status).toBe('erro');
    expect(chunks.insertMany).not.toHaveBeenCalled();
  });

  it('recusa passar do limite de materiais por projeto', async () => {
    const { service } = setup(MAX_MATERIALS_PER_PROJECT);
    await expect(service.add(pid, file('a.md', 'x'), 'aula')).rejects.toThrow(/Limite/);
  });

  it('apaga os trechos junto com o material e falha se ele não existe', async () => {
    const { service, materials, chunks } = setup();
    materials.findOneAndDelete.mockResolvedValueOnce({ _id: 'm' });
    await service.remove(pid, new Types.ObjectId().toHexString());
    expect(chunks.deleteMany).toHaveBeenCalled();
    materials.findOneAndDelete.mockResolvedValueOnce(null);
    await expect(service.remove(pid, new Types.ObjectId().toHexString())).rejects.toThrow(
      'não encontrado',
    );
  });

  it('indexa uma fonte web aprovada com a URL registrada pela busca', async () => {
    const { service, materials, chunks } = setup();
    const source = {
      title: 'Guia de referência',
      url: 'https://example.org/guide?source=registered',
      text: 'Conteúdo de referência '.repeat(20),
    };
    const saved = await service.addWebSource(pid, source);
    expect(saved).toMatchObject({ origin: 'web', sourceUrl: source.url, name: source.title });
    expect(materials.countDocuments).toHaveBeenCalledWith({
      projectId: expect.any(Types.ObjectId),
      origin: 'web',
    });
    expect(chunks.insertMany.mock.calls[0][0][0]).toMatchObject({
      page: 1,
      text: expect.stringContaining('Conteúdo'),
    });
  });

  it('aplica o limite de cinquenta fontes web por projeto', async () => {
    const { service } = setup(MAX_WEB_SOURCES_PER_PROJECT);
    await expect(
      service.addWebSource(pid, {
        title: 'Guia',
        url: 'https://example.org/guide',
        text: 'Conteúdo útil '.repeat(20),
      }),
    ).rejects.toThrow('Limite de 50 fontes web por projeto.');
  });

  it('reutiliza uma fonte já indexada e não duplica seus trechos', async () => {
    const { service, materials, chunks } = setup();
    const existing = { _id: 'already-indexed', sourceUrl: 'https://example.org/guide' };
    materials.findOne.mockImplementationOnce((() => ({
      lean: () => Promise.resolve(existing),
    })) as never);
    const result = await service.addWebSource(pid, {
      title: 'Guide',
      url: existing.sourceUrl,
      text: 'Conteúdo válido '.repeat(20),
    });
    expect(result).toBe(existing);
    expect(chunks.insertMany).not.toHaveBeenCalled();
  });

  it('mantém o limite dos uploads separado das fontes web', async () => {
    const { service, materials } = setup();
    await service.add(pid, file('aula.md', 'Texto útil'), 'aula');
    expect(materials.countDocuments).toHaveBeenCalledWith({
      projectId: expect.any(Types.ObjectId),
      origin: { $ne: 'web' },
    });
  });
});
