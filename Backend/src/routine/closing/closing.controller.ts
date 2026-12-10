import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ClosingService } from './closing.service';
import { ClosingDayQueryDto, CloseDayDto, SuggestStepsDto } from './closing.dto';

@ApiTags('closing')
@Controller('closing')
export class ClosingController {
  constructor(private readonly closing: ClosingService) {}

  @Get(':userId/day')
  @ApiOperation({
    summary: 'O ritual "Encerrar o dia": pendências, sugestões de preparo e a âncora de amanhã',
  })
  day(@Param('userId') userId: string, @Query() query: ClosingDayQueryDto) {
    const ids = (query.taskIds ?? '').split(',').filter(Boolean);
    return this.closing.view(userId, query.date, query.tzOffsetMinutes ?? 0, ids);
  }

  @Post(':userId/close')
  @ApiOperation({
    summary: 'Encerrar o dia: prepara o amanhã e dá destino às pendências (sem escolha, guardar)',
  })
  close(@Param('userId') userId: string, @Body() dto: CloseDayDto) {
    return this.closing.close(userId, dto);
  }

  @Post(':userId/suggest-steps')
  @ApiOperation({
    summary: 'Sugerir micro-passos com IA para quebrar uma pendência, usando o contexto da tarefa',
  })
  suggestSteps(@Param('userId') userId: string, @Body() dto: SuggestStepsDto) {
    return this.closing.suggestSteps(userId, dto);
  }

  @Get(':userId/shelf')
  @ApiOperation({ summary: 'Tarefas guardadas na estante (parking lot)' })
  shelf(@Param('userId') userId: string) {
    return this.closing.shelf(userId);
  }

  @Post(':userId/shelf/:taskId/return')
  @ApiOperation({ summary: 'Trazer a tarefa de volta da estante' })
  returnFromShelf(@Param('taskId') taskId: string) {
    return this.closing.returnFromShelf(taskId);
  }

  @Post(':userId/shelf/:taskId/archive')
  @ApiOperation({ summary: 'Arquivar uma tarefa guardada' })
  archive(@Param('taskId') taskId: string, @Body() body: { day: string }) {
    return this.closing.archive(taskId, body?.day);
  }
}
