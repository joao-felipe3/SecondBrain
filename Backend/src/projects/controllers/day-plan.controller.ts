import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../shared/user/current-user.decorator';
import { DayPlanQueryDto, WeekAdjustmentDto, WeekFitQueryDto } from '../dto/day-plan.dto';
import { DayPlanService } from '../services/planning/day-plan.service';
import { WeekFitService } from '../services/planning/week-fit.service';

@ApiTags('day-plan')
@Controller('day-plan')
export class DayPlanController {
  constructor(
    private readonly dayPlan: DayPlanService,
    private readonly weekFit: WeekFitService,
  ) {}

  @Get('week')
  @ApiOperation({ summary: 'A semana ainda cabe? Se não, até 3 propostas de ajuste' })
  week(@CurrentUser() userId: string, @Query() query: WeekFitQueryDto) {
    return this.weekFit.view(userId, query);
  }

  @Post('week')
  @ApiOperation({ summary: 'Aceitar, ignorar ou desfazer um ajuste da semana' })
  adjustWeek(@CurrentUser() userId: string, @Body() body: WeekAdjustmentDto) {
    return this.weekFit.decide(userId, body);
  }

  @Get()
  @ApiOperation({
    summary: 'Plano do dia por regras: top tarefas, blocos, tarefas em risco e a lista de hoje',
    description:
      'Recebe o dia local do cliente (`date`) e nunca calcula "hoje" no servidor. A pontuação considera prazo, ' +
      'prioridade, andamento, esforço restante, dependências, a onda do projeto e o prazo do projeto.',
  })
  getPlan(@Query() query: DayPlanQueryDto) {
    return this.dayPlan.getPlan(query);
  }

  @Post('explain')
  @ApiOperation({
    summary: 'Explica com IA a ordem do plano do dia (sob demanda; só envia nomes e razões)',
    description:
      'Responde `available: false` com o motivo (limite diário, crédito, erro) quando a IA não pode ser usada; ' +
      'o plano continua valendo.',
  })
  explain(@Query() query: DayPlanQueryDto) {
    return this.dayPlan.explain(query);
  }

  @Post('alerts')
  @ApiOperation({
    summary:
      'Cria em /alerts um alerta por tarefa em risco (um por tarefa e por dia; repetir não duplica)',
  })
  syncAlerts(@Query() query: DayPlanQueryDto) {
    return this.dayPlan.syncRiskAlerts(query);
  }
}
