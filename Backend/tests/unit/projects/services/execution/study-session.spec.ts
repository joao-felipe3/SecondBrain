import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { StudySessionService } from '@src/projects/services/execution/study-session.service';

const projectId = new Types.ObjectId().toHexString();
const now = new Date('2026-11-30T08:00:00.000Z');

const nodes = [
  { _id: 'raiz', name: 'Chinês', estimatedHours: 100 },
  { _id: 'p1', name: 'Prática de Fala', parentId: 'raiz', estimatedHours: 40 },
];

const setup = (entries: Array<Record<string, unknown>> = []) => {
  const chain = { sort: jest.fn(), limit: jest.fn(), lean: jest.fn().mockResolvedValue(entries) };
  chain.sort.mockReturnValue(chain);
  chain.limit.mockReturnValue(chain);
  const projectModel = { exists: jest.fn().mockResolvedValue({ _id: projectId }) };
  const wbsModel = { find: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue(nodes) }) };
  const progressModel = {
    find: jest.fn().mockReturnValue(chain),
    create: jest.fn().mockResolvedValue({}),
    findOneAndDelete: jest.fn().mockResolvedValue({ completedHours: 1.5 }),
  };
  const stats = { incrementHoursWorked: jest.fn().mockResolvedValue({}) };
  const service = new StudySessionService(
    projectModel as any,
    wbsModel as any,
    progressModel as any,
    stats as any,
  );
  return { service, projectModel, progressModel, stats };
};

describe('StudySessionService', () => {
  it('lista as sessões com o nome do pacote e os pacotes para escolher', async () => {
    const { service } = setup([
      {
        _id: 'e1',
        date: new Date('2026-11-29T12:00:00.000Z'),
        completedHours: 1,
        wbsNodeId: 'p1',
        note: 'conversa',
      },
    ]);
    const result = await service.list(projectId);
    expect(result.packages).toEqual([{ id: 'p1', name: 'Prática de Fala' }]);
    expect(result.sessions[0]).toMatchObject({
      id: 'e1',
      hours: 1,
      packageName: 'Prática de Fala',
      note: 'conversa',
    });
  });

  it('registra como manual, no pacote, e soma nas horas do projeto', async () => {
    const { service, progressModel, stats } = setup();
    await service.log(projectId, { hours: 1.5, packageId: 'p1', note: '  série  ' }, now);
    expect(progressModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        completedHours: 1.5,
        source: 'manual',
        wbsNodeId: 'p1',
        note: 'série',
        date: now,
      }),
    );
    expect(stats.incrementHoursWorked).toHaveBeenCalledWith(projectId, 1.5);
  });

  it('a sessão de hoje nunca fica no futuro; datas passadas ficam ao meio-dia', async () => {
    const { service, progressModel } = setup();
    await service.log(projectId, { hours: 1, date: '2026-11-30' }, now);
    expect(progressModel.create.mock.calls[0][0].date).toEqual(now);
    await service.log(projectId, { hours: 1, date: '2026-11-20' }, now);
    expect(progressModel.create.mock.calls[1][0].date).toEqual(new Date('2026-11-20T12:00:00.000Z'));
  });

  it('recusa data futura, pacote de outro projeto e projeto inexistente', async () => {
    const { service, progressModel, projectModel } = setup();
    await expect(service.log(projectId, { hours: 1, date: '2026-12-05' }, now)).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.log(projectId, { hours: 1, packageId: 'raiz' }, now)).rejects.toThrow(
      BadRequestException,
    );
    expect(progressModel.create).not.toHaveBeenCalled();
    projectModel.exists.mockResolvedValueOnce(null);
    await expect(service.list(projectId)).rejects.toThrow(NotFoundException);
  });

  it('apagar desfaz as horas; só registros manuais', async () => {
    const { service, progressModel, stats } = setup();
    const entryId = new Types.ObjectId().toHexString();
    await service.remove(projectId, entryId);
    expect(progressModel.findOneAndDelete).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'manual' }),
    );
    expect(stats.incrementHoursWorked).toHaveBeenCalledWith(projectId, -1.5);
    progressModel.findOneAndDelete.mockResolvedValueOnce(null);
    await expect(service.remove(projectId, entryId)).rejects.toThrow(NotFoundException);
  });
});
