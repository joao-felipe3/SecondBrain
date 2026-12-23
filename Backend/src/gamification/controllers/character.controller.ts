import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CharacterService } from '../services/character.service';
import { GameLedgerService } from '../services/game-ledger.service';
import { GameBackfillService } from '../services/backfill.service';
import {
  CharacterQueryDto,
  CheckInDto,
  LedgerQueryDto,
  DayCheckInDto,
  DayModeDto,
  ManualEnergyDto,
  SmallWinsDto,
  StressDto,
  SwitchClassDto,
} from '../dto/character.dto';
import { listCharacterClasses } from '../rules/character-classes';
import { ConsistencyService } from '../services/consistency.service';
import { PlayerXpImportService } from '../services/player-xp-import.service';
import { SkillTreeService } from '../services/skill-tree.service';
import { VitalsService } from '../services/vitals.service';
import { SanityPressureService } from '../services/sanity-pressure.service';

@ApiTags('character')
@Controller('character')
export class CharacterController {
  constructor(
    private readonly character: CharacterService,
    private readonly ledger: GameLedgerService,
    private readonly backfill: GameBackfillService,
    private readonly consistency: ConsistencyService,
    private readonly playerXpImport: PlayerXpImportService,
    private readonly skillTree: SkillTreeService,
    private readonly vitals: VitalsService,
    private readonly pressure: SanityPressureService,
  ) {}

  @Post(':userId/import-player-xp')
  @ApiOperation({
    summary:
      'Importar o XP do livro antigo do herói (player_xp). Simula por padrão; ?dryRun=false grava (idempotente).',
  })
  importPlayerXp(@Param('userId') userId: string, @Query('dryRun') dryRun?: string) {
    return this.playerXpImport.run(userId, dryRun !== 'false');
  }

  @Get(':userId')
  @ApiOperation({ summary: 'Snapshot versionado do personagem (nível, XP, moedas, HP, estado do jogo)' })
  snapshot(@Param('userId') userId: string, @Query() query: CharacterQueryDto) {
    return this.character.snapshot(userId, { tzOffsetMinutes: query.tzOffsetMinutes });
  }

  @Get(':userId/vitals')
  @ApiOperation({
    summary: 'HP, Energia, Sanidade e Durabilidade, com tendência de 7 dias e o que mexeu em cada um',
  })
  vitalsView(@Param('userId') userId: string, @Query() query: CharacterQueryDto) {
    return this.vitals.view(userId, { tzOffsetMinutes: query.tzOffsetMinutes });
  }

  @Post(':userId/check-in')
  @ApiOperation({ summary: 'Check-in manual: produtivo, neutro ou distração (no máximo um por hora)' })
  checkIn(@Param('userId') userId: string, @Body() body: CheckInDto) {
    return this.character.checkIn(userId, body.mood, new Date(), body.at);
  }

  @Get(':userId/classes')
  @ApiOperation({ summary: 'Catálogo das classes metodológicas disponíveis (Strategy Pattern)' })
  classes() {
    return listCharacterClasses();
  }

  @Get(':userId/skills')
  @ApiOperation({ summary: 'Árvore de habilidades utilitárias e evidências reais do livro-razão' })
  skills(@Param('userId') userId: string) {
    return this.skillTree.getSkillTree(userId);
  }

  @Post(':userId/skills/unlock')
  @ApiOperation({
    summary: 'Desbloquear habilidade utilitária validando pré-requisitos, evidência e pontos',
  })
  unlockSkill(@Param('userId') userId: string, @Body() body: { skillId: string }) {
    return this.skillTree.unlockSkill(userId, body.skillId);
  }

  @Post(':userId/class')
  @ApiOperation({ summary: 'Trocar classe metodológica do personagem (1× por dia, fora de combate)' })
  switchClass(@Param('userId') userId: string, @Body() body: SwitchClassDto) {
    return this.character.switchClass(userId, body.classId);
  }

  @Post(':userId/energy')
  @ApiOperation({ summary: 'Informar nível discreto manual de energia (0–100, sem biometria bruta)' })
  setManualEnergy(@Param('userId') userId: string, @Body() body: ManualEnergyDto) {
    return this.character.setManualEnergy(userId, body.level);
  }

  @Post(':userId/day-checkin')
  @ApiOperation({ summary: 'Check-in da manhã: sono e disposição viram a Energia do dia (Fase 14)' })
  dayCheckIn(@Param('userId') userId: string, @Body() body: DayCheckInDto) {
    return this.character.dayCheckIn(userId, body, new Date(), body.at);
  }

  @Post(':userId/day-mode')
  @ApiOperation({ summary: 'Aceitar o Berserk ou dispensar o modo do dia, só por hoje' })
  chooseDayMode(@Param('userId') userId: string, @Body() body: DayModeDto) {
    return this.character.chooseDayMode(userId, body.choice);
  }

  @Post(':userId/stress')
  @ApiOperation({ summary: 'Check-in opcional de estresse, um por período do dia (Fase 14)' })
  stressCheckIn(@Param('userId') userId: string, @Body() body: StressDto) {
    return this.pressure.stressCheckIn(userId, body.level);
  }

  @Post(':userId/small-wins')
  @ApiOperation({ summary: 'Ligar o modo vitórias pequenas por 24, 48 ou 72 h (opt-in)' })
  async startSmallWins(@Param('userId') userId: string, @Body() body: SmallWinsDto) {
    await this.consistency.startSmallWins(userId, body.hours);
    return this.character.snapshot(userId);
  }

  @Post(':userId/small-wins/stop')
  @ApiOperation({ summary: 'Recusar a oferta ou encerrar o modo vitórias pequenas' })
  async stopSmallWins(@Param('userId') userId: string) {
    await this.consistency.stopSmallWins(userId);
    return this.character.snapshot(userId);
  }

  @Get(':userId/ledger')
  @ApiOperation({ summary: 'Últimos lançamentos do razão (por que ganhei ou perdi)' })
  recent(@Param('userId') userId: string, @Query() query: LedgerQueryDto) {
    return this.ledger.recent(userId, query.limit);
  }

  @Get(':userId/loot')
  @ApiOperation({ summary: 'Coleção de butins das missões difíceis, do mais novo para o mais velho' })
  loot(@Param('userId') userId: string) {
    return this.ledger.lootDrops(userId, 200);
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
