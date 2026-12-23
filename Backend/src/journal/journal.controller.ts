import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PomodoroService } from '../pomodoro/pomodoro.service';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { JournalQueryDto, QualityDto } from './dto/journal.dto';
import { JournalService } from './services/journal.service';

/** Diário de treino (Fase 15B). Quem pede vem da sessão: nenhuma rota recebe `:userId` (ADR-025). */
@ApiTags('journal')
@Controller('journal')
export class JournalController {
  constructor(
    private readonly journal: JournalService,
    private readonly pomodoro: PomodoroService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Uma semana de sessões, com foco, interrupções, esforço e qualidade' })
  page(@CurrentUser() userId: string, @Query() query: JournalQueryDto) {
    return this.journal.page(userId, query.to);
  }

  @Get('tasks/:taskId')
  @ApiOperation({ summary: 'A história de uma tarefa: criação, início, pausas, adiamentos e conclusão' })
  story(@CurrentUser() userId: string, @Param('taskId', ParseObjectIdPipe) taskId: string) {
    return this.journal.story(userId, String(taskId));
  }

  @Patch('sessions/:id/quality')
  @ApiOperation({ summary: 'Dar uma nota de 1 a 5 a uma sessão de 25 min ou mais, ou apagar a nota' })
  async rate(
    @CurrentUser() userId: string,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() body: QualityDto,
  ) {
    await this.pomodoro.rate(userId, String(id), body.quality);
    return { quality: body.quality };
  }
}
