import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RpgQueryService } from './services/rpg-query.service';
import { RpgQueueService } from './services/rpg-queue.service';

@ApiTags('rpg')
@Controller('rpg')
export class RpgController {
  constructor(
    private readonly rpg: RpgQueryService,
    private readonly queue: RpgQueueService,
  ) {}

  @Get('entities/:userId')
  @ApiOperation({ summary: 'Lista entidades RPG (masmorras/bosses) com avaliação de Boss Gates' })
  listEntities(
    @Param('userId') userId: string,
    @Query('projectId') projectId?: string,
    @Query('taskId') taskId?: string,
  ): Promise<Array<Record<string, unknown>>> {
    return this.rpg.listEntities(userId, { projectId, taskId });
  }

  @Get('jobs/:userId')
  @ApiOperation({ summary: 'Lista jobs de geração RPG em andamento ou recentes' })
  listJobs(@Param('userId') userId: string, @Query('taskId') taskId?: string) {
    return this.rpg.listJobs(userId, taskId);
  }

  @Get('jobs/:userId/:taskId')
  @ApiOperation({ summary: 'Status do último job de geração de uma tarefa' })
  jobStatus(@Param('userId') userId: string, @Param('taskId') taskId: string) {
    return this.rpg.jobStatus(userId, taskId);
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
    return this.rpg.realm(userId, projectId);
  }
}
