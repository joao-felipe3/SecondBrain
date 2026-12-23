import { Types } from 'mongoose';
import { AlertsService } from '@src/tasks/services/monitoring/alerts.service';

describe('AlertsService.upsertForTask', () => {
  it('um alerta por assunto: atualiza o texto e só marca como não lido ao criar', async () => {
    const saved = { _id: 'alerta' };
    const findOneAndUpdate = jest.fn().mockImplementation(() => ({
      orFail: () => ({ exec: () => Promise.resolve(saved) }),
    }));
    const service = new AlertsService({ findOneAndUpdate } as never);
    const taskId = new Types.ObjectId().toString();

    const result = await service.upsertForTask({
      taskId,
      kind: 'deviation',
      type: 'warning',
      message: 'O tempo gasto passou 50% do esperado',
    });

    expect(result).toBe(saved);
    const [filter, update, options] = findOneAndUpdate.mock.calls[0] as any[];
    expect(String(filter.task)).toBe(taskId);
    expect(filter.kind).toBe('deviation');
    expect(update.$set.message).toBe('O tempo gasto passou 50% do esperado');
    expect(update.$set).not.toHaveProperty('isRead');
    expect(update.$setOnInsert.isRead).toBe(false);
    expect(options.upsert).toBe(true);
  });
});
