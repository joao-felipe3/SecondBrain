import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CORE_DRIVES,
  MOTIVATION_MAP,
  MOTIVATION_MAP_VERSION,
  hatBalance,
  mechanicsWithBrain,
} from '../rules/motivation-map';
import { REWARD_TUNING, RULES_VERSION } from '../rules/reward-rules.util';

/** Transparência: as regras e o mapa de motivação, para a tela "Como o jogo funciona". */
@ApiTags('game')
@Controller('game')
export class GameController {
  @Get('motivation-map')
  @ApiOperation({
    summary: 'Mecânicas do jogo, Core Drives do Octalysis, White/Black Hat e como desligar',
  })
  motivationMap() {
    return {
      version: MOTIVATION_MAP_VERSION,
      coreDrives: CORE_DRIVES,
      balance: hatBalance(),
      mechanics: mechanicsWithBrain(MOTIVATION_MAP),
    };
  }

  @Get('rules')
  @ApiOperation({ summary: 'Versão e números das regras de recompensa' })
  rules() {
    return { version: RULES_VERSION, tuning: REWARD_TUNING };
  }
}
