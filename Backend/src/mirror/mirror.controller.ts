import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { ConversationQueryDto, DebriefAnswerDto, PatternKeyDto } from './dto/mirror.dto';
import { DebriefService } from './services/debrief.service';
import { LoadService } from './services/load.service';
import { PatternsService } from './services/patterns.service';

/** Espelho Metacognitivo (Fase 15B). Quem pede vem da sessão: nenhuma rota recebe `:userId` (ADR-025). */
@ApiTags('mirror')
@Controller('mirror')
export class MirrorController {
  constructor(
    private readonly debrief: DebriefService,
    private readonly patterns: PatternsService,
    private readonly load: LoadService,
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

  @Get('load')
  @ApiOperation({ summary: 'Carga de base, fadiga recente e saldo, ou quanto falta para saber' })
  loadView(@CurrentUser() userId: string) {
    return this.load.view(userId);
  }

  @Get('patterns')
  @ApiOperation({ summary: 'O que se repete nos últimos 30 dias, e o que tem ajudado' })
  patternsView(@CurrentUser() userId: string) {
    return this.patterns.view(userId);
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
