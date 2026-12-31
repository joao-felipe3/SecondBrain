import { Body, Controller, Delete, Get, Headers, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import {
  CreateDateIdeaDto,
  CreateProtectedBlockDto,
  UpdateDateIdeaDto,
  UpdateProtectedBlockDto,
} from './relationship-dates-time.dto';
import { RelationshipDatesTimeService } from './relationship-dates-time.service';
import type { DateWeatherFit } from './schemas/relationship-date-idea.schema';

/**
 * Rotas da Fase 20 — Fatia 3: Banco de Encontros, Sugestões por Energia/Agenda e Tempo Protegido.
 * Todas exigem `X-Vault-Token` de sessão destrancada em memória.
 */
@ApiTags('relationships')
@Controller('relationships')
export class RelationshipDatesTimeController {
  constructor(private readonly service: RelationshipDatesTimeService) {}

  @Get('date-ideas')
  @ApiOperation({ summary: 'Listar banco de encontros (filtro opcional "algo novo juntos")' })
  listDateIdeas(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Query('personId') personId: string,
    @Query('onlyNewTogether') onlyNewTogether?: string,
  ) {
    return this.service.listDateIdeas(userId, vaultToken, personId, onlyNewTogether === 'true');
  }

  @Post('date-ideas')
  @ApiOperation({ summary: 'Adicionar ideia ao banco de encontros (Item 22)' })
  createDateIdea(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Body() dto: CreateDateIdeaDto,
  ) {
    return this.service.createDateIdea(userId, vaultToken, dto);
  }

  @Patch('date-ideas/:id')
  @ApiOperation({ summary: 'Atualizar encontro (já fizemos / quero repetir / reserva / notas)' })
  updateDateIdea(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('id') id: string,
    @Body() dto: UpdateDateIdeaDto,
  ) {
    return this.service.updateDateIdea(userId, vaultToken, id, dto);
  }

  @Delete('date-ideas/:id')
  @ApiOperation({ summary: 'Remover ideia do banco de encontros' })
  deleteDateIdea(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('id') id: string,
  ) {
    return this.service.deleteDateIdea(userId, vaultToken, id);
  }

  @Get('date-ideas/suggestions')
  @ApiOperation({ summary: 'Sugerir encontros por dia, orçamento, clima e Energia (Item 24)' })
  suggestDates(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Query('personId') personId: string,
    @Query('date') date?: string,
    @Query('maxBudgetBrl') maxBudgetBrl?: string,
    @Query('weather') weather?: DateWeatherFit,
    @Query('onlyNewTogether') onlyNewTogether?: string,
  ) {
    const parsedBudget =
      maxBudgetBrl !== undefined && maxBudgetBrl !== '' && Number.isFinite(Number(maxBudgetBrl))
        ? Number(maxBudgetBrl)
        : null;
    return this.service.suggestDates(userId, vaultToken, {
      personId,
      date,
      maxBudgetBrl: parsedBudget,
      weather,
      onlyNewTogether: onlyNewTogether === 'true',
    });
  }

  @Get('protected-blocks')
  @ApiOperation({ summary: 'Listar blocos de tempo protegido (encontros e rituais)' })
  listProtectedBlocks(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Query('personId') personId: string,
  ) {
    return this.service.listProtectedBlocks(userId, vaultToken, personId);
  }

  @Post('protected-blocks')
  @ApiOperation({ summary: 'Agendar Tempo Protegido ("Reservado" + silêncio do Guardião/avisos)' })
  createProtectedBlock(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Body() dto: CreateProtectedBlockDto,
  ) {
    return this.service.createProtectedBlock(userId, vaultToken, dto);
  }

  @Patch('protected-blocks/:id')
  @ApiOperation({ summary: 'Atualizar bloco de tempo protegido (status / reserva feita)' })
  updateProtectedBlock(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('id') id: string,
    @Body() dto: UpdateProtectedBlockDto,
  ) {
    return this.service.updateProtectedBlock(userId, vaultToken, id, dto);
  }

  @Delete('protected-blocks/:id')
  @ApiOperation({ summary: 'Remover bloco de tempo protegido, compromisso e janela de silêncio' })
  deleteProtectedBlock(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('id') id: string,
  ) {
    return this.service.deleteProtectedBlock(userId, vaultToken, id);
  }

  @Get('protected-blocks/week-warning')
  @ApiOperation({ summary: 'Aviso antes de faltar tempo na semana seguinte (Item 27)' })
  getNextWeekSpaceWarning(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Query('personId') personId: string,
    @Query('referenceDate') referenceDate?: string,
  ) {
    return this.service.getNextWeekSpaceWarning(userId, vaultToken, personId, referenceDate);
  }
}
