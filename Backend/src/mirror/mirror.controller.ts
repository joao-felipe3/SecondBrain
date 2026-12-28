import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import {
  ConversationQueryDto,
  CyclePlanDto,
  DebriefAnswerDto,
  FlowFeedbackDto,
  LearningRewardDto,
  LightWeekChoiceDto,
  PatternKeyDto,
  RecoveryDayDto,
  SelfProfileDto,
  StartHelpDto,
  TechniqueDto,
} from './dto/mirror.dto';
import { CyclePlanService } from './services/cycle-plan.service';
import { DebriefService } from './services/debrief.service';
import { FlowLevelingService } from './services/flow-leveling.service';
import { LoadService } from './services/load.service';
import { PatternsService } from './services/patterns.service';
import { PortraitService } from './services/portrait.service';
import { StartHelpService } from './services/start-help.service';
import { TechniquesService } from './services/techniques.service';

/** Espelho Metacognitivo (Fase 15B). Quem pede vem da sessão: nenhuma rota recebe `:userId` (ADR-025). */
@ApiTags('mirror')
@Controller('mirror')
export class MirrorController {
  constructor(
    private readonly debrief: DebriefService,
    private readonly patterns: PatternsService,
    private readonly load: LoadService,
    private readonly techniques: TechniquesService,
    private readonly portrait: PortraitService,
    private readonly startHelp: StartHelpService,
    private readonly cyclePlan: CyclePlanService,
    private readonly flowLeveling: FlowLevelingService,
  ) {}

  @Get('conversation')
  @ApiOperation({ summary: 'A conversa do dia, se alguma tarefa concluída fugiu do plano' })
  async conversation(@CurrentUser() userId: string, @Query() query: ConversationQueryDto) {
    return { conversation: await this.debrief.conversation(userId, query.day) };
  }

  @Post('conversation')
  @ApiOperation({ summary: 'Guardar as respostas da conversa; sem nenhuma, ela conta como pulada' })
  answer(@CurrentUser() userId: string, @Body() body: DebriefAnswerDto) {
    return this.debrief.answer(userId, body);
  }

  @Get('portrait')
  @ApiOperation({ summary: 'O que o app já observou e o que a pessoa contou de si' })
  portraitView(@CurrentUser() userId: string) {
    return this.portrait.view(userId);
  }

  @Post('portrait')
  @ApiOperation({ summary: 'Guardar as três respostas; sem nenhuma, apaga o que havia' })
  savePortrait(@CurrentUser() userId: string, @Body() body: SelfProfileDto) {
    return this.portrait.save(userId, body);
  }

  @Get('plan')
  @ApiOperation({ summary: 'O plano de algumas semanas e o andamento dele; `null` sem plano' })
  planView(@CurrentUser() userId: string) {
    return this.cyclePlan.view(userId);
  }

  @Get('plan/options')
  @ApiOperation({ summary: 'Projetos e hábitos que podem entrar no plano, com a meta que já é costume' })
  planOptions(@CurrentUser() userId: string) {
    return this.cyclePlan.options(userId);
  }

  @Post('plan')
  @ApiOperation({ summary: 'Montar ou mudar o plano; trocar o principal recomeça as semanas' })
  savePlan(@CurrentUser() userId: string, @Body() body: CyclePlanDto) {
    return this.cyclePlan.save(userId, body);
  }

  @Post('plan/recovery-day')
  @ApiOperation({ summary: 'Marcar ou desmarcar um dia específico como recuperação deliberada' })
  setRecoveryDay(@CurrentUser() userId: string, @Body() body: RecoveryDayDto) {
    return this.cyclePlan.setRecoveryDay(userId, body.active, body.day);
  }

  @Delete('plan')
  @ApiOperation({ summary: 'Parar o plano; o que já foi feito continua no diário' })
  stopPlan(@CurrentUser() userId: string) {
    return this.cyclePlan.stop(userId);
  }

  @Get('techniques')
  @ApiOperation({ summary: 'As técnicas pessoais: "quando X, eu faço Y"' })
  listTechniques(@CurrentUser() userId: string) {
    return this.techniques.list(userId);
  }

  @Get('techniques/for-task/:taskId')
  @ApiOperation({ summary: 'Até 2 técnicas que combinam com esta tarefa agora' })
  techniquesFor(@CurrentUser() userId: string, @Param('taskId', ParseObjectIdPipe) taskId: string) {
    return this.techniques.forTask(userId, String(taskId));
  }

  @Post('techniques')
  createTechnique(@CurrentUser() userId: string, @Body() body: TechniqueDto) {
    return this.techniques.create(userId, body);
  }

  @Patch('techniques/:id')
  updateTechnique(
    @CurrentUser() userId: string,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() body: TechniqueDto,
  ) {
    return this.techniques.update(userId, String(id), body);
  }

  @Delete('techniques/:id')
  removeTechnique(@CurrentUser() userId: string, @Param('id', ParseObjectIdPipe) id: string) {
    return this.techniques.remove(userId, String(id));
  }

  @Post('patterns/technique')
  @ApiOperation({ summary: 'Guardar um padrão como técnica, ligada à situação dele' })
  techniqueFromPattern(@CurrentUser() userId: string, @Body() body: PatternKeyDto) {
    return this.techniques.createFromPattern(userId, body.key);
  }

  @Get('start-help')
  @ApiOperation({ summary: 'Tarefas adiadas que pedem ajuda para começar, ou a resposta se ajudou' })
  startHelps(@CurrentUser() userId: string) {
    return this.startHelp.list(userId);
  }

  @Get('start-help/score')
  @ApiOperation({ summary: 'Quantas vezes cada jeito de começar ajudou, e o que isso já permite dizer' })
  startScore(@CurrentUser() userId: string) {
    return this.startHelp.score(userId);
  }

  @Delete('start-help/score')
  @ApiOperation({ summary: 'Zerar o placar: o aprendizado recomeça' })
  forgetStartScore(@CurrentUser() userId: string) {
    return this.startHelp.forget(userId);
  }

  @Patch('start-help/reward')
  @ApiOperation({
    summary: 'Ajustar feature flags e pesos da função de recompensa do aprendizado (Fase 16, item 16)',
  })
  updateStartReward(@CurrentUser() userId: string, @Body() body: LearningRewardDto) {
    return this.startHelp.updateReward(userId, body as Record<string, unknown>);
  }

  @Post('start-help/:taskId')
  @ApiOperation({ summary: 'Escolher um jeito de começar, dizer se ajudou ou dispensar' })
  chooseStartHelp(
    @CurrentUser() userId: string,
    @Param('taskId', ParseObjectIdPipe) taskId: string,
    @Body() body: StartHelpDto,
  ) {
    return this.startHelp.choose(userId, String(taskId), body.choice);
  }

  @Get('load')
  @ApiOperation({ summary: 'Carga de base, fadiga recente e saldo, ou quanto falta para saber' })
  loadView(@CurrentUser() userId: string) {
    return this.load.view(userId);
  }

  @Post('light-week')
  @ApiOperation({ summary: 'Aceitar, recusar ou encerrar a semana leve' })
  chooseLightWeek(@CurrentUser() userId: string, @Body() body: LightWeekChoiceDto) {
    return this.load.chooseLightWeek(userId, body.choice);
  }

  @Get('flow')
  @ApiOperation({
    summary: 'Nivelamento dinâmico para Flow e auditoria dos sinais (Fase 16, itens 18 e 21)',
  })
  flowView(@CurrentUser() userId: string) {
    return this.flowLeveling.view(userId);
  }

  @Post('flow/feedback')
  @ApiOperation({ summary: 'Registrar correção rápida ("foi fácil / na medida / foi difícil")' })
  flowFeedback(@CurrentUser() userId: string, @Body() body: FlowFeedbackDto) {
    return this.flowLeveling.recordFeedback(userId, body);
  }

  @Delete('flow/feedback')
  @ApiOperation({ summary: 'Zerar a calibração de Flow: o aprendizado recomeça' })
  forgetFlowFeedback(@CurrentUser() userId: string) {
    return this.flowLeveling.forget(userId);
  }

  @Get('patterns')
  @ApiOperation({ summary: 'O que se repete nos últimos 30 dias, e o que tem ajudado' })
  patternsView(@CurrentUser() userId: string) {
    return this.patterns.view(userId);
  }

  @Get('patterns/unclear')
  @ApiOperation({ summary: 'Tarefa sem definição clara virou padrão? Liga o aviso ao criar uma tarefa' })
  unclearRepeats(@CurrentUser() userId: string) {
    return this.patterns.unclearRepeats(userId);
  }

  @Post('patterns/rule')
  @ApiOperation({ summary: 'Confirmar a regra "se X, então Y" proposta para um padrão' })
  confirmRule(@CurrentUser() userId: string, @Body() body: PatternKeyDto) {
    return this.patterns.confirmRule(userId, body.key);
  }

  @Post('patterns/dismiss')
  @ApiOperation({ summary: 'Deixar um padrão de lado por 30 dias' })
  dismissPattern(@CurrentUser() userId: string, @Body() body: PatternKeyDto) {
    return this.patterns.dismiss(userId, body.key);
  }
}
