import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CombatService, type CombatSnapshot } from './services/combat.service';
import { CriticalStrikeService, type CriticalStrikeResult } from './services/critical-strike.service';
import { RogueliteService, type RogueliteRetreatResult } from './services/roguelite.service';
import { ThreatScannerService, type ThreatScanSummary } from './services/threat-scanner.service';

@ApiTags('combat')
@Controller('combat')
export class CombatController {
  constructor(
    private readonly combat: CombatService,
    private readonly criticalStrike: CriticalStrikeService,
    private readonly threatScanner: ThreatScannerService,
    private readonly roguelite: RogueliteService,
  ) {}

  @Get('state/:userId')
  getState(@Param('userId') userId: string): Promise<CombatSnapshot> {
    return this.combat.getState(userId);
  }

  @Post('start/:userId')
  start(
    @Param('userId') userId: string,
    @Body()
    body: { taskId: string; projectId?: string | null; focusKind?: 'focus' | 'maker' | 'sprint' },
  ): Promise<CombatSnapshot> {
    return this.combat.startCombat(userId, body);
  }

  @Post('tick/:userId')
  tick(@Param('userId') userId: string): Promise<CombatSnapshot> {
    return this.combat.tickCombat(userId);
  }

  @Post('interrupt/:userId')
  interrupt(
    @Param('userId') userId: string,
    @Body() body: { reason?: string } = {},
  ): Promise<CombatSnapshot> {
    return this.combat.interruptCombat(userId, body?.reason);
  }

  @Post('resume/:userId')
  resume(@Param('userId') userId: string): Promise<CombatSnapshot> {
    return this.combat.resumeCombat(userId);
  }

  @Post('finish/:userId')
  finish(
    @Param('userId') userId: string,
    @Body() body: { completed?: boolean } = {},
  ): Promise<CombatSnapshot> {
    return this.combat.finishCombat(userId, { completed: Boolean(body?.completed) });
  }

  @Post('critical-strike/checklist/:userId')
  checklistCriticalStrike(
    @Param('userId') userId: string,
    @Body() body: { taskId: string; stepId: string },
  ): Promise<CriticalStrikeResult> {
    return this.criticalStrike.triggerChecklistStep(userId, body);
  }

  @Post('threat-scan/:userId')
  runThreatScan(@Param('userId') userId: string): Promise<ThreatScanSummary> {
    return this.threatScanner.scanNow(userId);
  }

  @Post('roguelite/retreat/:userId')
  retreatRoguelite(@Param('userId') userId: string): Promise<RogueliteRetreatResult> {
    return this.roguelite.evaluateAndRetreat(userId);
  }

  @Post('tactical-break/:userId')
  tacticalBreak(@Param('userId') userId: string, @Body() body: { taskId?: string } = {}) {
    return this.combat.tacticalBreak(userId, body?.taskId);
  }
}
