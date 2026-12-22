import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BreakAnswerDto, BreakStretchDto, BreakTakenDto, CompleteRecoveryDto } from './recovery.dto';
import { RecoveryService } from './recovery.service';

@ApiTags('recovery')
@Controller('recovery')
export class RecoveryController {
  constructor(private readonly recovery: RecoveryService) {}

  @Get(':userId')
  @ApiOperation({
    summary: 'Quests de Recuperação, prêmios que restam hoje e o ritmo da pessoa (Fase 14)',
  })
  view(@Param('userId') userId: string) {
    return this.recovery.view(userId);
  }

  @Post(':userId/complete')
  @ApiOperation({ summary: 'Concluir uma Quest de Recuperação (até 3 premiadas por dia)' })
  complete(@Param('userId') userId: string, @Body() body: CompleteRecoveryDto) {
    return this.recovery.complete(userId, body.quest, body.seconds);
  }

  @Post(':userId/break/due')
  @HttpCode(200)
  @ApiOperation({ summary: 'O foco sem pausa chegou ao limite: sugere a pausa, uma vez por sequência' })
  due(@Param('userId') userId: string, @Body() body: BreakStretchDto) {
    return this.recovery.breakDue(userId, body.stretch);
  }

  @Post(':userId/break/answer')
  @HttpCode(200)
  @ApiOperation({ summary: 'Pausar, adiar 10 min ou deixar passar a pausa sugerida' })
  answer(@Param('userId') userId: string, @Body() body: BreakAnswerDto) {
    return this.recovery.breakAnswer(userId, body.stretch, body.answer);
  }

  @Post(':userId/break/taken')
  @HttpCode(200)
  @ApiOperation({ summary: 'A pausa sugerida passou de 3 min: premia uma vez por sequência' })
  taken(@Param('userId') userId: string, @Body() body: BreakTakenDto) {
    return this.recovery.breakTaken(userId, body.stretch, body.seconds);
  }
}
