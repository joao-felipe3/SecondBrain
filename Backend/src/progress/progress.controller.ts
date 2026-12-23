import { Body, Controller, Delete, Get, Param, ParseEnumPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { envString } from '../config/env';
import { CurrentUser } from '../shared/user/current-user.decorator';
import {
  AcceptManyDto,
  AcceptSuggestionDto,
  CreateLinkDto,
  FusedDto,
  SourceRuleDto,
  SuggestionsQueryDto,
  WorkSpanDto,
  WritingSpanDto,
} from './dto/progress.dto';
import { GuardianDevice } from '../shared/auth/guardian-device.decorator';
import { PROGRESS_SOURCES, progressSourceCatalog, type ProgressSource } from './rules/progress-sources';
import { AutoRulesService } from './services/auto-rules.service';
import { CalendarProgressService } from './services/calendar-progress.service';
import { GuardianProgressService } from './services/guardian-progress.service';
import { ProgressLearningService } from './services/progress-learning.service';
import { SuggestionsService } from './services/suggestions.service';
import { TaskLinksService } from './services/task-links.service';
import { TaskProgressService } from './services/task-progress.service';

const SourcePipe = new ParseEnumPipe(
  Object.fromEntries(PROGRESS_SOURCES.map((source) => [source, source])),
);

/** Progresso automático (Fase 15A). Quem pede vem da sessão: nenhuma rota recebe `:userId` (ADR-025). */
@ApiTags('progress')
@Controller('progress')
export class ProgressController {
  constructor(
    private readonly suggestions: SuggestionsService,
    private readonly links: TaskLinksService,
    private readonly guardian: GuardianProgressService,
    private readonly calendar: CalendarProgressService,
    private readonly rules: AutoRulesService,
    private readonly learning: ProgressLearningService,
    private readonly taskProgress: TaskProgressService,
  ) {}

  @Get('sources')
  @ApiOperation({ summary: 'As fontes de progresso e o que cada uma lê' })
  sources() {
    return progressSourceCatalog({ github: Boolean(envString('GITHUB_WEBHOOK_SECRET')) });
  }

  @Get('suggestions')
  @ApiOperation({ summary: 'Sugestões que esperam resposta até um dia' })
  async pending(@CurrentUser() userId: string, @Query() query: SuggestionsQueryDto) {
    await this.calendar.refresh(userId);
    await this.rules.run(userId);
    return this.suggestions.pending(userId, query.day);
  }

  @Get('automatic')
  @ApiOperation({ summary: 'O que as regras automáticas registraram, para ver e desfazer' })
  automatic(@CurrentUser() userId: string, @Query() query: SuggestionsQueryDto) {
    return this.suggestions.automatic(userId, query.day);
  }

  @Post('suggestions/:id/undo')
  @ApiOperation({ summary: 'Desfazer o que uma regra automática registrou' })
  undo(@CurrentUser() userId: string, @Param('id', ParseObjectIdPipe) id: string) {
    return this.suggestions.undo(userId, String(id));
  }

  @Post('suggestions/accept')
  @ApiOperation({ summary: 'Aceitar várias sugestões como estão' })
  acceptMany(@CurrentUser() userId: string, @Body() body: AcceptManyDto) {
    return this.suggestions.acceptMany(userId, body.ids);
  }

  @Post('suggestions/:id/accept')
  @ApiOperation({ summary: 'Aceitar uma sugestão, com ou sem ajuste de horário e tarefa' })
  accept(
    @CurrentUser() userId: string,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() body: AcceptSuggestionDto,
  ) {
    return this.suggestions.accept(userId, [String(id), ...(body.with ?? [])], body);
  }

  @Post('suggestions/:id/discard')
  @ApiOperation({ summary: 'Descartar uma sugestão' })
  discard(
    @CurrentUser() userId: string,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() body?: FusedDto,
  ) {
    return this.suggestions.discard(userId, [String(id), ...(body?.with ?? [])]);
  }

  @GuardianDevice()
  @Post('guardian/sessions')
  @ApiOperation({ summary: 'Um período de trabalho visto pelo Guardião: vira uma sessão sugerida' })
  guardianSession(@CurrentUser() userId: string, @Body() body: WorkSpanDto) {
    return this.guardian.record(userId, body);
  }

  @GuardianDevice()
  @Post('guardian/writing')
  @ApiOperation({
    summary: 'Palavras novas num arquivo vinculado: viram uma sessão de escrita sugerida',
  })
  guardianWriting(@CurrentUser() userId: string, @Body() body: WritingSpanDto) {
    return this.guardian.recordWriting(userId, body);
  }

  @Get('tasks/:taskId/links')
  @ApiOperation({
    summary: 'Vínculos de uma tarefa, alvos prováveis, progresso estimado e regras das fontes',
  })
  taskLinks(@CurrentUser() userId: string, @Param('taskId', ParseObjectIdPipe) taskId: string) {
    return this.taskProgress.view(userId, String(taskId));
  }

  @Patch('tasks/:taskId/sources/:source')
  @ApiOperation({ summary: 'Ligar ou desligar o registro automático de uma fonte nesta tarefa' })
  async setRule(
    @CurrentUser() userId: string,
    @Param('taskId', ParseObjectIdPipe) taskId: string,
    @Param('source', SourcePipe) source: ProgressSource,
    @Body() body: SourceRuleDto,
  ) {
    await this.rules.set(userId, String(taskId), source, body.automatic);
    return { automatic: body.automatic };
  }

  @Post('tasks/:taskId/sources/:source/resume')
  @ApiOperation({ summary: 'Voltar a sugerir depois de recusas seguidas' })
  async resume(
    @CurrentUser() userId: string,
    @Param('taskId', ParseObjectIdPipe) taskId: string,
    @Param('source', SourcePipe) source: ProgressSource,
  ) {
    await this.learning.forget(userId, String(taskId), source);
    return { resumed: true };
  }

  @Post('tasks/:taskId/links')
  @ApiOperation({
    summary: 'Vincular a tarefa a um repositório, pasta, documento, bloco da rotina ou site',
  })
  addLink(
    @CurrentUser() userId: string,
    @Param('taskId', ParseObjectIdPipe) taskId: string,
    @Body() body: CreateLinkDto,
  ) {
    return this.links.add(userId, String(taskId), body);
  }

  @Post('tasks/:taskId/links/suggest')
  @ApiOperation({ summary: 'Pedir à IA que escolha vínculos entre os alvos que já existem' })
  suggestLinks(@CurrentUser() userId: string, @Param('taskId', ParseObjectIdPipe) taskId: string) {
    return this.links.suggestWithAi(userId, String(taskId));
  }

  @Delete('links/:id')
  @ApiOperation({ summary: 'Remover um vínculo' })
  removeLink(@CurrentUser() userId: string, @Param('id', ParseObjectIdPipe) id: string) {
    return this.links.remove(userId, String(id));
  }
}
