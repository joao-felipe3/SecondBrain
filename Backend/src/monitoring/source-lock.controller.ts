import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { GuardianDevice } from '../shared/auth/guardian-device.decorator';
import { FreePassDto, ReleaseLockDto, UpdateSourceLockDto } from './dto/source-lock.dto';
import { SourceUnlockService, type SourceLockView } from './services/source-unlock.service';

/** Trava das fontes e passes das recompensas (extensão da Fase 6). Toda rota devolve o estado novo. */
@ApiTags('monitoring')
@Controller('monitoring/:userId/guardian/lock')
export class SourceLockController {
  constructor(private readonly unlock: SourceUnlockService) {}

  @Get()
  @ApiOperation({ summary: 'A trava das fontes, os passes guardados e o que cabe hoje' })
  view(@Param('userId') userId: string): Promise<SourceLockView> {
    return this.unlock.view(userId);
  }

  @Patch()
  @ApiOperation({ summary: 'Ligar, renovar ou ajustar a trava; o que afrouxa vale a partir de amanhã' })
  update(@Param('userId') userId: string, @Body() body: UpdateSourceLockDto): Promise<SourceLockView> {
    return this.unlock.update(userId, body);
  }

  @GuardianDevice()
  @Post('emergency')
  @ApiOperation({ summary: 'Emergência: abrir todas as fontes até o fim do dia' })
  emergency(@Param('userId') userId: string, @Body() body: ReleaseLockDto): Promise<SourceLockView> {
    return this.unlock.release(userId, 'emergency', body);
  }

  @Post('rest')
  @ApiOperation({ summary: 'Abrir mão da trava hoje, com a Energia ou a Sanidade críticas' })
  rest(@Param('userId') userId: string, @Body() body: ReleaseLockDto): Promise<SourceLockView> {
    return this.unlock.release(userId, 'wellbeing', { reason: body.reason });
  }

  @GuardianDevice()
  @Post('passes/:passId/start')
  @ApiOperation({ summary: 'Começar um passe guardado, ou continuar o que o foco interrompeu' })
  start(@Param('userId') userId: string, @Param('passId') passId: string): Promise<SourceLockView> {
    return this.unlock.start(userId, passId);
  }

  @GuardianDevice()
  @Post('free-pass')
  @ApiOperation({ summary: 'Usar o passe grátis do dia numa fonte' })
  free(@Param('userId') userId: string, @Body() body: FreePassDto): Promise<SourceLockView> {
    return this.unlock.startFree(userId, body.rewardId);
  }
}
