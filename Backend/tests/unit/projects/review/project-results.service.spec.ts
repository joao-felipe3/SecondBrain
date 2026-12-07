import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { ProjectResultsService } from '../../../../src/projects/services/review/project-results.service';

const pid = new Types.ObjectId().toHexString();
const now = new Date('2026-12-06T15:00:00.000Z');

function setup(count = 0) {
  const model = {
    countDocuments: jest.fn().mockResolvedValue(count),
    create: jest.fn((doc: Record<string, unknown>) => Promise.resolve(doc)),
    findOneAndDelete: jest.fn(),
  };
  return { model, service: new ProjectResultsService(model as never) };
}
const base = { kind: 'simulado' as const, title: ' Simulado 1 ', scorePct: 45 };

describe('ProjectResultsService', () => {
  it('guarda o resultado com título limpo, tópicos e a data do dia escolhido', async () => {
    const { service, model } = setup();
    await service.add(
      pid,
      { ...base, date: '2026-12-01', topics: [{ name: ' Lógica ', scorePct: 20 }], note: ' dificil ' },
      now,
    );
    const saved = model.create.mock.calls[0][0];
    expect(saved).toMatchObject({
      title: 'Simulado 1',
      scorePct: 45,
      topics: [{ name: 'Lógica', scorePct: 20 }],
      note: 'dificil',
    });
    expect((saved.date as Date).toISOString()).toBe('2026-12-01T12:00:00.000Z');
  });

  it('sem data, usa agora; data no futuro, recusa; data de hoje não passa de agora', async () => {
    const { service, model } = setup();
    await service.add(pid, base, now);
    expect(model.create.mock.calls[0][0].date).toBe(now);
    await expect(service.add(pid, { ...base, date: '2026-12-20' }, now)).rejects.toThrow(
      BadRequestException,
    );
    await service.add(pid, { ...base, date: '2026-12-06' }, now);
    expect((model.create.mock.calls[1][0].date as Date).getTime()).toBeLessThanOrEqual(now.getTime());
  });

  it('recusa passar do limite por projeto', async () => {
    const { service } = setup(200);
    await expect(service.add(pid, base, now)).rejects.toThrow(/Limite/);
  });

  it('remover um resultado que não existe responde 404', async () => {
    const { service, model } = setup();
    model.findOneAndDelete.mockResolvedValueOnce(null);
    await expect(service.remove(pid, new Types.ObjectId().toHexString())).rejects.toThrow(
      NotFoundException,
    );
  });
});
