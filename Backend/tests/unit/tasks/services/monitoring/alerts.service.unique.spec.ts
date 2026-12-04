import { Types } from 'mongoose';
import { AlertsService } from '@src/tasks/services/monitoring/alerts.service';

describe('AlertsService.createUnique', () => {
  const taskId = new Types.ObjectId().toString();
  const input = { taskId, type: 'warning' as const, message: 'Atrasada', recommendation: 'Replanejar' };
  const since = new Date('2026-12-03T03:00:00.000Z');
  let model: { findOne: jest.Mock; create: jest.Mock };
  let service: AlertsService;

  beforeEach(() => {
    model = {
      findOne: jest.fn().mockReturnValue({ exec: () => Promise.resolve(null) }),
      create: jest.fn().mockResolvedValue({ _id: 'novo' }),
    };
    service = new AlertsService(model as any);
  });

  it('cria quando a tarefa ainda não tem alerta igual desde o começo do dia', async () => {
    expect(await service.createUnique(input, since)).toEqual({ _id: 'novo' });
    const filter = model.findOne.mock.calls[0]![0];
    expect(String(filter.task)).toBe(taskId);
    expect(filter.message).toBe('Atrasada');
    expect(filter.createdAt).toEqual({ $gte: since });
    expect(model.create).toHaveBeenCalledTimes(1);
  });

  it('não cria quando já existe um igual no dia', async () => {
    model.findOne.mockReturnValue({ exec: () => Promise.resolve({ _id: 'velho' }) });
    expect(await service.createUnique(input, since)).toBeNull();
    expect(model.create).not.toHaveBeenCalled();
  });

  it('sem tarefa (alerta geral), cria sem consultar', async () => {
    await service.createUnique({ type: 'info', message: 'Oi' }, since);
    expect(model.findOne).not.toHaveBeenCalled();
    expect(model.create).toHaveBeenCalledTimes(1);
  });
});
