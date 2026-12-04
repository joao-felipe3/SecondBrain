import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CharacterService } from '../services/character.service';
import { GameLedgerService } from '../services/game-ledger.service';
import { GameBackfillService } from '../services/backfill.service';
import { CharacterQueryDto, CheckInDto, LedgerQueryDto } from '../dto/character.dto';

@ApiTags('character')
@Controller('character')
export class CharacterController {
  constructor(
    private readonly character: CharacterService,
    private readonly ledger: GameLedgerService,
    private readonly backfill: GameBackfillService,
  ) {}

  @Get(':userId')
  @ApiOperation({ summary: 'Snapshot versionado do personagem (nível, XP, moedas, HP, estado do jogo)' })
  snapshot(@Param('userId') userId: string, @Query() query: CharacterQueryDto) {
    return this.character.snapshot(userId, { tzOffsetMinutes: query.tzOffsetMinutes });
  }

  @Post(':userId/check-in')
  @ApiOperation({ summary: 'Check-in manual: produtivo, neutro ou distração (no máximo um por hora)' })
  checkIn(@Param('userId') userId: string, @Body() body: CheckInDto) {
    return this.character.checkIn(userId, body.mood);
  }

  @Get(':userId/ledger')
  @ApiOperation({ summary: 'Últimos lançamentos do razão (por que ganhei ou perdi)' })
  recent(@Param('userId') userId: string, @Query() query: LedgerQueryDto) {
    return this.ledger.recent(userId, query.limit);
  }

  @Post(':userId/rebuild')
  @ApiOperation({ summary: 'Refazer a projeção do personagem a partir do razão' })
  rebuild(@Param('userId') userId: string) {
    return this.ledger.rebuild(userId);
  }

  @Post(':userId/backfill')
  @ApiOperation({
    summary: 'Lançar o XP das tarefas já concluídas (idempotente; roda só quando pedido)',
  })
  backfillTasks(@Param('userId') userId: string) {
    return this.backfill.backfillCompletedTasks(userId);
  }
}
