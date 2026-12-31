import { Body, Controller, Delete, Get, Headers, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import {
  CreateAgreementDto,
  CreateMomentDto,
  CreateReflectionDto,
  ReviewAgreementDto,
} from './relationship-journal.dto';
import { RelationshipJournalService } from './relationship-journal.service';
import type { ReflectionKind } from './schemas/relationship-reflection.schema';

/**
 * Rotas da Fase 20 — Fatia 4: Diário de momentos (foto + álbum), Reflexão semanal (3 min),
 * "Meu lado", "Visão de fora" pós-briga (7 min) e Combinados.
 */
@ApiTags('relationships')
@Controller('relationships')
export class RelationshipJournalController {
  constructor(private readonly service: RelationshipJournalService) {}

  @Get('moments')
  @ApiOperation({ summary: 'Listar linha do tempo do Diário de momentos (Item 28)' })
  listMoments(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Query('personId') personId: string,
  ) {
    return this.service.listMoments(userId, vaultToken, personId);
  }

  @Post('moments')
  @ApiOperation({ summary: 'Adicionar momento com texto, foto cifrada e data (Item 28)' })
  createMoment(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Body() dto: CreateMomentDto,
  ) {
    return this.service.createMoment(userId, vaultToken, dto);
  }

  @Delete('moments/:id')
  @ApiOperation({ summary: 'Remover momento do Diário' })
  deleteMoment(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('id') id: string,
  ) {
    return this.service.deleteMoment(userId, vaultToken, id);
  }

  @Get('moments/album')
  @ApiOperation({ summary: 'Exportar Diário de momentos em álbum HTML autocontido (Item 28)' })
  exportMomentsAlbum(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Query('personId') personId: string,
  ) {
    return this.service.exportMomentsAlbum(userId, vaultToken, personId);
  }

  @Get('reflections')
  @ApiOperation({ summary: 'Listar reflexões (semanal, Meu lado, Visão de fora)' })
  listReflections(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Query('personId') personId: string,
    @Query('kind') kind?: ReflectionKind,
  ) {
    return this.service.listReflections(userId, vaultToken, personId, kind);
  }

  @Post('reflections')
  @ApiOperation({ summary: 'Salvar reflexão semanal (3 min), Meu lado ou Visão de fora (7 min)' })
  createReflection(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Body() dto: CreateReflectionDto,
  ) {
    return this.service.createReflection(userId, vaultToken, dto);
  }

  @Delete('reflections/:id')
  @ApiOperation({ summary: 'Remover reflexão' })
  deleteReflection(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('id') id: string,
  ) {
    return this.service.deleteReflection(userId, vaultToken, id);
  }

  @Get('agreements')
  @ApiOperation({ summary: 'Listar combinados com data de revisão (Item 32)' })
  listAgreements(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Query('personId') personId: string,
  ) {
    return this.service.listAgreements(userId, vaultToken, personId);
  }

  @Post('agreements')
  @ApiOperation({ summary: 'Criar combinado com data opcional de revisão (Item 32)' })
  createAgreement(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Body() dto: CreateAgreementDto,
  ) {
    return this.service.createAgreement(userId, vaultToken, dto);
  }

  @Patch('agreements/:id/review')
  @ApiOperation({ summary: 'Revisar combinado ("funciona / precisa mudar / não faz mais sentido")' })
  reviewAgreement(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('id') id: string,
    @Body() dto: ReviewAgreementDto,
  ) {
    return this.service.reviewAgreement(userId, vaultToken, id, dto);
  }

  @Delete('agreements/:id')
  @ApiOperation({ summary: 'Remover combinado' })
  deleteAgreement(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('id') id: string,
  ) {
    return this.service.deleteAgreement(userId, vaultToken, id);
  }
}
