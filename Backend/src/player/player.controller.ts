import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PlayerService, type PlayerView } from './player.service';
import { CheckinDto, UpdateEquippedDto } from './dto/player.dto';

@ApiTags('player')
@Controller('player')
export class PlayerController {
  constructor(private readonly playerService: PlayerService) {}

  @Get(':userId')
  @ApiOperation({ summary: 'Herói do jogador: nível, XP, humor, equipamento e últimos ganhos' })
  getPlayer(@Param('userId') userId: string): Promise<PlayerView> {
    return this.playerService.view(userId);
  }

  @Post(':userId/checkin')
  @ApiOperation({ summary: 'Check-in manual de humor (produtivo, neutro, distracao)' })
  checkin(@Param('userId') userId: string, @Body() dto: CheckinDto): Promise<PlayerView> {
    return this.playerService.checkin(userId, dto.mood, dto.at);
  }

  @Patch(':userId/equipped')
  @ApiOperation({ summary: 'Equipa ou tira itens (texto equipa, null tira)' })
  setEquipped(@Param('userId') userId: string, @Body() dto: UpdateEquippedDto): Promise<PlayerView> {
    return this.playerService.setEquipped(userId, dto as Record<string, unknown>);
  }
}
