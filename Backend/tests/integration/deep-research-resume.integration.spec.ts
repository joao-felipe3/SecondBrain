import mongoose, { Types, type Model } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { MethodResearchService } from '../../src/projects/services/review/method-research.service';
import {
  type ProjectPlanReviewDocument,
  ProjectPlanReviewSchema,
} from '../../src/projects/schemas/project-plan-review.schema';

jest.setTimeout(120_000);

/** O identificador guardado é o que impede pagar duas vezes: aqui com o banco de verdade (em memória). */
describe('pesquisa profunda: retomada depois de uma queda', () => {
  let mongo: MongoMemoryServer;
  let reviews: Model<ProjectPlanReviewDocument>;
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    reviews = mongoose.model(
      'DeepResearchSpec',
      ProjectPlanReviewSchema,
    ) as unknown as Model<ProjectPlanReviewDocument>;
  });
  afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });

  it('começa uma vez, retoma a mesma e depois reaproveita o dossiê', async () => {
    const pid = new Types.ObjectId().toHexString();
    const deep = {
      start: jest.fn().mockResolvedValue({ id: 'i1', model: 'deep', startedAt: new Date() }),
      wait: jest
        .fn()
        .mockRejectedValueOnce(new Error('servidor reiniciou'))
        .mockResolvedValue({ text: 'Dossiê.', sources: [{ title: 'A', url: 'https://a.com' }] }),
    };
    const service = new MethodResearchService(
      { findById: async () => ({ name: 'Violão' }) } as never,
      {} as never,
      {} as never,
      reviews as never,
      deep as never,
    );
    const run = () => service.research(pid, { kind: 'curriculum', deep: true });

    await expect(run()).rejects.toThrow('reiniciou');
    expect(await service.latest(pid, 'curriculum')).toBeNull();

    expect(await run()).toMatchObject({ method: 'Dossiê.', cached: false });
    expect(deep.wait).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'i1' }));
    expect(await run()).toMatchObject({ method: 'Dossiê.', cached: true });
    expect(deep.start).toHaveBeenCalledTimes(1);

    const saved = await reviews.find({ projectId: new Types.ObjectId(pid) }).lean();
    expect(saved).toHaveLength(1);
    expect(saved[0].deepTask).toBeUndefined();
  });
});
