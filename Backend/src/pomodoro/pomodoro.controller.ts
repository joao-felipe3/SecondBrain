import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PomodoroService } from './pomodoro.service';
import {
  CreateSessionDto,
  DeepWorkTodayQueryDto,
  ListSessionsQueryDto,
  StartSessionDto,
} from './dto/pomodoro.dto';

@ApiTags('pomodoro')
@Controller('pomodoro')
export class PomodoroController {
  constructor(private readonly pomodoro: PomodoroService) {}

  @Post('sessions/:userId/start')
  @ApiOperation({
    summary: 'Validar início de sessão (exige critério observável para Quest profunda em Bloco Maker)',
  })
  startSession(@Param('userId') userId: string, @Body() dto: StartSessionDto) {
    return this.pomodoro.startSession(userId, dto);
  }

  @Post('sessions/:userId')
  @ApiOperation({ summary: 'Registrar uma sessão de pomodoro (foco, pausa ou sprint de 2 minutos)' })
  create(@Param('userId') userId: string, @Body() dto: CreateSessionDto) {
    return this.pomodoro.create(userId, dto);
  }

  @Get('sessions/:userId')
  @ApiOperation({ summary: 'Listar as sessões do usuário (mais novas primeiro, até 500)' })
  list(@Param('userId') userId: string, @Query() query: ListSessionsQueryDto) {
    return this.pomodoro.list(userId, query);
  }

  @Get(':userId/tasks/:taskId/next-step')
  @ApiOperation({ summary: 'O próximo passo que a pessoa deixou anotado no último bloco desta tarefa' })
  async nextStep(@Param('userId') userId: string, @Param('taskId') taskId: string) {
    return { nextStep: await this.pomodoro.nextStep(userId, taskId) };
  }

  @Get(':userId/deep-work-today')
  @ApiOperation({ summary: 'Placar diário de Deep Work (focus + maker concluídos hoje vs meta de 4h)' })
  deepWorkToday(@Param('userId') userId: string, @Query() query: DeepWorkTodayQueryDto) {
    const offset = query.tzOffsetMinutes !== undefined ? Number(query.tzOffsetMinutes) : 0;
    return this.pomodoro.deepWorkToday(userId, offset);
  }
}
