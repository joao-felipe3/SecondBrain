import { Body, Controller, Delete, Get, Headers, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import {
  CreateCareItemDto,
  CreateGiftDto,
  CreateImportantDateDto,
  UpdateCareItemDto,
  UpdateGiftDto,
  UpdateImportantDateDto,
} from './relationship-care-gifts.dto';
import { RelationshipCareGiftsService } from './relationship-care-gifts.service';
import type { CareItemKind } from './schemas/relationship-care-item.schema';

@ApiTags('relationships')
@Controller('relationships')
export class RelationshipCareGiftsController {
  constructor(private readonly careGifts: RelationshipCareGiftsService) {}

  @Get('care')
  @ApiOperation({
    summary: 'Listar ajuda discreta (com ideias usadas) e gratidão específica (Itens 13 e 14)',
  })
  listCare(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Query('personId') personId: string,
    @Query('kind') kind?: CareItemKind,
  ) {
    return this.careGifts.listCareItems(userId, vaultToken, personId, kind);
  }

  @Post('care')
  @ApiOperation({
    summary: 'Criar ajuda discreta (opcionalmente reservando "Reservado") ou nota de gratidão',
  })
  createCare(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Body() dto: CreateCareItemDto,
  ) {
    return this.careGifts.createCareItem(userId, vaultToken, dto);
  }

  @Patch('care/:id')
  @ApiOperation({
    summary: 'Atualizar ajuda discreta (ajudou? / reservar bloco) ou marcar agradecimento',
  })
  updateCare(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('id') id: string,
    @Body() dto: UpdateCareItemDto,
  ) {
    return this.careGifts.updateCareItem(userId, vaultToken, id, dto);
  }

  @Delete('care/:id')
  @ApiOperation({ summary: 'Remover registro de cuidado ou gratidão' })
  removeCare(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('id') id: string,
  ) {
    return this.careGifts.removeCareItem(userId, vaultToken, id);
  }

  @Get('dates')
  @ApiOperation({ summary: 'Listar datas importantes com avisos escalonados configuráveis (Item 15)' })
  listDates(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Query('personId') personId: string,
  ) {
    return this.careGifts.listDates(userId, vaultToken, personId);
  }

  @Post('dates')
  @ApiOperation({ summary: 'Cadastrar data importante com avisos escalonados' })
  createDate(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Body() dto: CreateImportantDateDto,
  ) {
    return this.careGifts.createDate(userId, vaultToken, dto);
  }

  @Patch('dates/:id')
  @ApiOperation({ summary: 'Atualizar data importante ou antecedência dos avisos' })
  updateDate(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('id') id: string,
    @Body() dto: UpdateImportantDateDto,
  ) {
    return this.careGifts.updateDate(userId, vaultToken, id, dto);
  }

  @Delete('dates/:id')
  @ApiOperation({ summary: 'Remover data importante' })
  removeDate(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('id') id: string,
  ) {
    return this.careGifts.removeDate(userId, vaultToken, id);
  }

  @Get('gifts')
  @ApiOperation({
    summary: 'Listar banco de presentes ("Ela pediu" primeiro) e histórico (Itens 16–20)',
  })
  listGifts(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Query('personId') personId: string,
  ) {
    return this.careGifts.listGifts(userId, vaultToken, personId);
  }

  @Post('gifts')
  @ApiOperation({ summary: 'Adicionar ideia de presente ou presente-experiência' })
  createGift(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Body() dto: CreateGiftDto,
  ) {
    return this.careGifts.createGift(userId, vaultToken, dto);
  }

  @Patch('gifts/:id')
  @ApiOperation({ summary: 'Atualizar planejamento, status ou registrar reação ao presente entregue' })
  updateGift(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('id') id: string,
    @Body() dto: UpdateGiftDto,
  ) {
    return this.careGifts.updateGift(userId, vaultToken, id, dto);
  }

  @Delete('gifts/:id')
  @ApiOperation({ summary: 'Remover presente' })
  removeGift(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('id') id: string,
  ) {
    return this.careGifts.removeGift(userId, vaultToken, id);
  }

  @Get('off-date-treat')
  @ApiOperation({
    summary: 'Sugestão ocasional de mimo fora de data (desligável, sem frequência fixa — Item 21)',
  })
  getOffDateTreat(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Query('personId') personId: string,
    @Query('preview') preview?: string,
  ) {
    return this.careGifts.getOffDateTreat(userId, vaultToken, personId, preview === 'true');
  }
}
