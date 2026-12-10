import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Model } from 'mongoose';
import { RealmLore } from './schemas/realm-lore.schema';
import { RpgEntity } from './schemas/rpg-entity.schema';
import { RpgGenerationJob } from './schemas/rpg-generation-job.schema';
import { BossGateService } from './services/boss-gate.service';
import { RpgQueueService } from './services/rpg-queue.service';

@ApiTags('rpg')
@Controller('rpg')
export class RpgController {
  constructor(
    @InjectModel(RpgEntity.name) private readonly entities: Model<RpgEntity>,
    @InjectModel(RealmLore.name) private readonly realms: Model<RealmLore>,
    @InjectModel(RpgGenerationJob.name) private readonly jobs: Model<RpgGenerationJob>,
    private readonly queue: RpgQueueService,
    private readonly bossGate: BossGateService,
  ) {}

  @Get('entities/:userId')
  @ApiOperation({ summary: 'Lista entidades RPG (masmorras/bosses) com avaliação de Boss Gates' })
  async listEntities(
    @Param('userId') userId: string,
    @Query('projectId') projectId?: string,
    @Query('taskId') taskId?: string,
  ): Promise<Array<Record<string, unknown>>> {
    const filter: Record<string, unknown> = { userId };
    if (projectId) filter.projectId = projectId;
    if (taskId) filter.taskId = taskId;
    const rows = await this.entities.find(filter).sort({ createdAt: -1 }).limit(300).lean();

    return Promise.all(
      rows.map(async (entity) => ({
        ...entity,
        gateStatus:
          entity.kind === 'boss'
            ? await this.bossGate.evaluate(userId, entity.taskId, entity.gates)
            : { unlocked: true, reasons: [], progress: { sessions: 0, drills: 0, durability: 100 } },
      })),
    );
  }

  @Get('jobs/:userId')
  @ApiOperation({ summary: 'Lista jobs de geração RPG em andamento ou recentes' })
  async listJobs(@Param('userId') userId: string, @Query('taskId') taskId?: string) {
    const filter: Record<string, unknown> = { userId };
    if (taskId) filter.taskId = taskId;
    return this.jobs.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  }

  @Get('jobs/:userId/:taskId')
  @ApiOperation({ summary: 'Status do último job de geração de uma tarefa' })
  async jobStatus(@Param('userId') userId: string, @Param('taskId') taskId: string) {
    return this.jobs.findOne({ userId, taskId }).sort({ createdAt: -1 }).lean();
  }

  @Post('entities/:userId/:taskId/conjure')
  @ApiOperation({ summary: 'Conjurar/regerar entidade RPG com IA sob demanda' })
  conjure(@Param('userId') userId: string, @Param('taskId') taskId: string) {
    return this.queue.conjureWithAi(userId, taskId);
  }

  @Post('entities/:userId/:taskId/replay')
  @ApiOperation({ summary: 'Replay determinístico da geração RPG a partir do snapshot salvo' })
  replay(@Param('userId') userId: string, @Param('taskId') taskId: string) {
    return this.queue.replay(userId, taskId);
  }

  @Get('realms/:userId/:projectId')
  @ApiOperation({ summary: 'Contexto narrativo estruturado do Projeto (Reino/Facção)' })
  realm(@Param('userId') userId: string, @Param('projectId') projectId: string) {
    return this.realms.findOne({ userId, projectId }).lean();
  }
}
