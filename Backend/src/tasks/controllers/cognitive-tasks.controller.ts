import { BadRequestException, Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { EstimationBiasService, FlowAdvisorService, ZeigarnikService } from '../services/cognitive';

@ApiTags('tasks-cognitive')
@Controller('tasks')
export class CognitiveTasksController {
  constructor(
    private readonly zeigarnikService: ZeigarnikService,
    private readonly flowAdvisor: FlowAdvisorService,
    private readonly estimationBias: EstimationBiasService,
  ) {}

  @Get(':userId/zeigarnik')
  @ApiOperation({ summary: 'Listar pendências Zeigarnik, próximo passo e chunks de projetos grandes' })
  async getZeigarnik(@Param('userId') userId: string, @Query('projectId') projectId?: string) {
    if (!userId || userId === 'undefined' || userId === 'null') {
      throw new BadRequestException('userId inválido');
    }
    return this.zeigarnikService.getCognitiveSummary(userId, { projectId });
  }

  @Get(':userId/flow-hints')
  @ApiOperation({ summary: 'Classificar tarefas abertas em ansiosas (Decompor) ou entediantes (Batch)' })
  async getFlowHints(@Param('userId') userId: string, @Query('projectId') projectId?: string) {
    if (!userId || userId === 'undefined' || userId === 'null') {
      throw new BadRequestException('userId inválido');
    }
    return this.flowAdvisor.getFlowHints(userId, { projectId });
  }

  @Get(':userId/estimation-bias')
  @ApiOperation({
    summary: 'Relatório de viés de estimativa por tag (>= 3 amostras) e padrões observados',
  })
  async getEstimationBias(@Param('userId') userId: string) {
    if (!userId || userId === 'undefined' || userId === 'null') {
      throw new BadRequestException('userId inválido');
    }
    return this.estimationBias.getEstimationBias(userId);
  }

  @Post(':userId/learned-preferences/apply')
  @ApiOperation({ summary: 'Aplicar multiplicador/padrão aprendido às preferências transparentes' })
  async applyLearnedPreference(
    @Param('userId') userId: string,
    @Body()
    body: {
      tag?: string;
      multiplier?: number;
      peakHour?: number | null;
      preferredFocusMinutes?: number | null;
    },
  ) {
    if (!userId || userId === 'undefined' || userId === 'null') {
      throw new BadRequestException('userId inválido');
    }
    return this.estimationBias.applyPreference(userId, body ?? {});
  }

  @Delete(':userId/learned-preferences')
  @ApiOperation({ summary: 'Resetar todos os padrões aprendidos do usuário' })
  async resetLearnedPreferences(@Param('userId') userId: string) {
    if (!userId || userId === 'undefined' || userId === 'null') {
      throw new BadRequestException('userId inválido');
    }
    return this.estimationBias.resetPreferences(userId);
  }

  @Post(':userId/suggestions/:key/dismiss')
  @ApiOperation({ summary: 'Adiar/ignorar recomendação cognitiva sem punição' })
  async dismissSuggestion(
    @Param('userId') userId: string,
    @Param('key') key: string,
    @Body() body?: { cooldownHours?: number },
  ) {
    if (!userId || !key) {
      throw new BadRequestException('userId e key são obrigatórios');
    }
    return this.zeigarnikService.dismissSuggestion(userId, key, body?.cooldownHours);
  }
}
