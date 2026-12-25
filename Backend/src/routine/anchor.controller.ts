import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AnchorService } from './anchor.service';
import {
  AnchorDayQueryDto,
  AttachTaskDto,
  CompleteAnchorDto,
  FirstQuestQueryDto,
  UndoAnchorQueryDto,
} from './dto/routine.dto';

@ApiTags('anchors')
@Controller('anchors')
export class AnchorController {
  constructor(private readonly anchors: AnchorService) {}

  @Get(':userId/day')
  @ApiOperation({ summary: 'Âncoras do dia, com a pilha de tarefas e a situação de cada uma' })
  day(@Param('userId') userId: string, @Query() query: AnchorDayQueryDto) {
    return this.anchors.day(userId, query.date, query.tzOffsetMinutes ?? 0);
  }

  @Get(':userId/first-quest')
  @ApiOperation({ summary: 'Primeira Quest depois da âncora (skip = "trocar")' })
  firstQuest(@Param('userId') userId: string, @Query() query: FirstQuestQueryDto) {
    return this.anchors.firstQuest(userId, query.blockId, query.date, query.skip ?? 0);
  }

  @Post(':userId/complete')
  @ApiOperation({
    summary: 'Responder à âncora: aconteceu (abre a janela do Combo X2) ou, numa refeição, pulei',
  })
  complete(@Param('userId') userId: string, @Body() dto: CompleteAnchorDto) {
    return this.anchors.complete(userId, dto);
  }

  @Delete(':userId/complete/:blockId')
  @ApiOperation({ summary: 'Desfazer a resposta à âncora naquele dia' })
  undo(
    @Param('userId') userId: string,
    @Param('blockId') blockId: string,
    @Query() query: UndoAnchorQueryDto,
  ) {
    return this.anchors.undo(userId, blockId, query.date);
  }

  @Post(':userId/attach')
  @ApiOperation({ summary: 'Prender uma tarefa à âncora do dia (até 3 por âncora)' })
  attach(@Param('userId') userId: string, @Body() dto: AttachTaskDto) {
    return this.anchors.attach(userId, dto);
  }

  @Delete(':userId/attach/:taskId')
  @ApiOperation({ summary: 'Soltar a tarefa da âncora' })
  detach(@Param('taskId') taskId: string) {
    return this.anchors.detach(taskId);
  }
}
