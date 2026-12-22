import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { EffortAnswerDto, EffortDayDto, EffortNudgeDto, EffortTaskDto } from '../dto/effort.dto';
import { EffortService } from '../services/effort.service';

@ApiTags('effort')
@Controller('effort')
export class EffortController {
  constructor(private readonly effort: EffortService) {}

  @Post(':userId/day')
  @HttpCode(200)
  @ApiOperation({ summary: 'Custo previsto das missões do dia e a Energia que há para elas (Fase 14)' })
  day(@Param('userId') userId: string, @Body() body: EffortDayDto) {
    return this.effort.day(userId, body.date, body.tasks);
  }

  @Post(':userId/ask')
  @HttpCode(200)
  @ApiOperation({ summary: 'Vale perguntar o RPE desta missão? No máximo 5 perguntas por dia' })
  ask(@Param('userId') userId: string, @Body() body: EffortTaskDto) {
    return this.effort.ask(userId, body.taskId);
  }

  @Post(':userId/answer')
  @ApiOperation({ summary: 'Responder o RPE (1 a 10) de uma missão concluída; devolve o personagem' })
  answer(@Param('userId') userId: string, @Body() body: EffortAnswerDto) {
    return this.effort.answer(userId, body.taskId, body.rpe);
  }

  @Post(':userId/nudge')
  @ApiOperation({ summary: 'Corrigir a previsão: "mais leve" ou "mais pesada" conta como uma resposta' })
  nudge(@Param('userId') userId: string, @Body() body: EffortNudgeDto) {
    return this.effort.nudge(userId, body);
  }
}
