import { Types } from 'mongoose';
import { ProjectMaterialsService } from '../../../../src/projects/services/materials/project-materials.service';

const lean = <T>(value: T) => ({ lean: () => Promise.resolve(value) });
const aula = new Types.ObjectId();
const prova = new Types.ObjectId();

function service(
  chunks: { materialId: Types.ObjectId; page: number; text: string }[],
  materials = defaultMaterials,
) {
  const materialsModel = { find: jest.fn(() => lean(materials)) };
  const chunksModel = { find: jest.fn(() => lean(chunks)) };
  return new ProjectMaterialsService(materialsModel as never, chunksModel as never);
}

const defaultMaterials = [
  { _id: aula, name: 'aula.pdf', kind: 'aula' },
  {
    _id: prova,
    name: 'prova-2023.pdf',
    kind: 'prova',
    topics: [{ name: 'Busca em largura', count: 3 }],
  },
];
const pid = new Types.ObjectId().toHexString();

describe('ProjectMaterialsService.buildContext', () => {
  it('devolve o texto do prompt e o que entrou: arquivos, páginas e tópicos', async () => {
    const svc = service([
      { materialId: aula, page: 3, text: 'Busca em largura explora por níveis' },
      { materialId: aula, page: 3, text: 'Busca em largura usa uma fila' },
      { materialId: aula, page: 7, text: 'Busca em largura e grafos' },
    ]);
    const { text, used } = await svc.buildContext(pid, 'busca em largura');
    expect(text).toContain('<<<MATERIAIS');
    expect(text).toContain('Busca em largura (3x)');
    // a mesma página não se repete
    expect(used?.sources).toEqual(
      expect.arrayContaining([
        { material: 'aula.pdf', kind: 'aula', page: 3 },
        { material: 'aula.pdf', kind: 'aula', page: 7 },
      ]),
    );
    expect(used?.sources.filter((s) => s.page === 3)).toHaveLength(1);
    expect(used?.topics).toEqual([{ name: 'Busca em largura', count: 3 }]);
  });

  it('sem trechos nem tópicos, não há contexto e `used` é nulo', async () => {
    const svc = service([], [{ _id: aula, name: 'aula.pdf', kind: 'aula' }]);
    expect(await svc.buildContext(pid, 'qualquer coisa')).toEqual({ text: '', used: null });
  });

  it('registra no log quantos trechos e tópicos entraram', async () => {
    const svc = service([{ materialId: aula, page: 1, text: 'Busca em largura' }]);
    const log = jest
      .spyOn((svc as unknown as { logger: { log: () => void } }).logger, 'log')
      .mockImplementation();
    await svc.buildContext(pid, 'busca', { label: 'plan-with-ai' });
    expect(log).toHaveBeenCalledWith(expect.stringContaining('[plan-with-ai]'));
    expect(log).toHaveBeenCalledWith(expect.stringContaining('1 trecho(s)'));
  });
});
