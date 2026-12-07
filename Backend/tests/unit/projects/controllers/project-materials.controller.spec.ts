import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ProjectMaterialsController } from '@src/projects/controllers/project-materials.controller';

const file = {
  originalname: 'aula.pdf',
  mimetype: 'application/pdf',
  size: 10,
  buffer: Buffer.from('x'),
};

describe('ProjectMaterialsController', () => {
  let projects: { findOne: jest.Mock };
  let materials: { list: jest.Mock; add: jest.Mock; remove: jest.Mock };
  let controller: ProjectMaterialsController;

  beforeEach(() => {
    projects = { findOne: jest.fn().mockResolvedValue({ _id: 'p1' }) };
    materials = {
      list: jest.fn().mockResolvedValue([{ name: 'a.pdf' }]),
      add: jest.fn().mockResolvedValue({ name: 'aula.pdf' }),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    controller = new ProjectMaterialsController(projects as never, materials as never);
  });

  it('lista os materiais do projeto', async () => {
    expect(await controller.list('p1')).toEqual([{ name: 'a.pdf' }]);
  });

  it('envia o arquivo com o tipo informado', async () => {
    await controller.upload('p1', file, 'prova');
    expect(materials.add).toHaveBeenCalledWith('p1', file, 'prova');
  });

  it('tipo desconhecido vira "outro"', async () => {
    await controller.upload('p1', file, 'qualquer');
    expect(materials.add).toHaveBeenCalledWith('p1', file, 'outro');
  });

  it('sem arquivo, responde 400', async () => {
    await expect(controller.upload('p1', undefined, 'aula')).rejects.toThrow(BadRequestException);
    expect(materials.add).not.toHaveBeenCalled();
  });

  it('projeto inexistente, responde 404 em todas as rotas', async () => {
    projects.findOne.mockResolvedValue(null);
    await expect(controller.list('x')).rejects.toThrow(NotFoundException);
    await expect(controller.upload('x', file, 'aula')).rejects.toThrow(NotFoundException);
    await expect(controller.remove('x', 'm1')).rejects.toThrow(NotFoundException);
    expect(materials.add).not.toHaveBeenCalled();
  });

  it('remove o material pelo id', async () => {
    await controller.remove('p1', 'm1');
    expect(materials.remove).toHaveBeenCalledWith('p1', 'm1');
  });
});
