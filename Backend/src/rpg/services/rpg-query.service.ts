import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { RealmLore } from '../schemas/realm-lore.schema';
import { RpgEntity } from '../schemas/rpg-entity.schema';
import { RpgGenerationJob } from '../schemas/rpg-generation-job.schema';
import { BossGateService } from './boss-gate.service';

const OPEN_GATE = { unlocked: true, reasons: [], progress: { sessions: 0, drills: 0, durability: 100 } };

/** Leituras do RPG para a tela: entidades (com o estado do Boss Gate), jobs de geração e o reino do projeto. */
@Injectable()
export class RpgQueryService {
  constructor(
    @InjectModel(RpgEntity.name) private readonly entities: Model<RpgEntity>,
    @InjectModel(RealmLore.name) private readonly realms: Model<RealmLore>,
    @InjectModel(RpgGenerationJob.name) private readonly jobs: Model<RpgGenerationJob>,
    private readonly bossGate: BossGateService,
  ) {}

  async listEntities(
    userId: string,
    query: { projectId?: string; taskId?: string },
  ): Promise<Array<Record<string, unknown>>> {
    const filter: Record<string, unknown> = { userId: String(userId) };
    if (query.projectId) filter.projectId = String(query.projectId);
    if (query.taskId) filter.taskId = String(query.taskId);
    const rows = await this.entities.find(filter).sort({ createdAt: -1 }).limit(300).lean();

    return Promise.all(
      rows.map(async (entity) => ({
        ...entity,
        gateStatus:
          entity.kind === 'boss'
            ? await this.bossGate.evaluate(userId, entity.taskId, entity.gates)
            : OPEN_GATE,
      })),
    );
  }

  listJobs(userId: string, taskId?: string) {
    const filter: Record<string, unknown> = { userId: String(userId) };
    if (taskId) filter.taskId = String(taskId);
    return this.jobs.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  }

  jobStatus(userId: string, taskId: string) {
    return this.jobs.findOne({ userId, taskId }).sort({ createdAt: -1 }).lean();
  }

  realm(userId: string, projectId: string) {
    return this.realms.findOne({ userId, projectId }).lean();
  }
}
