import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import {
  AddKitchenReminderDto,
  AddShoppingItemDto,
  CreatePantryItemDto,
  GenerateBatchPrepDto,
  GenerateShoppingListDto,
  ReservePrepBlockDto,
  UpdateKitchenReminderDto,
  UpdatePantryItemDto,
  UpdatePrepStepDto,
  UpdateShoppingItemDto,
} from './market-prep.dto';
import { MarketPrepService } from './market-prep.service';

@ApiTags('nutrition')
@Controller('nutrition')
export class MarketPrepController {
  constructor(private readonly marketPrep: MarketPrepService) {}

  @Get('pantry')
  @ApiOperation({ summary: 'Listar despensa simples com vencimentos e receitas sugeridas (Item 9)' })
  getPantry(@CurrentUser() userId: string) {
    return this.marketPrep.getPantryOverview(userId);
  }

  @Post('pantry')
  @ApiOperation({ summary: 'Adicionar item na despensa' })
  addPantryItem(@CurrentUser() userId: string, @Body() dto: CreatePantryItemDto) {
    return this.marketPrep.addPantryItem(userId, dto);
  }

  @Patch('pantry/:id')
  @ApiOperation({ summary: 'Atualizar quantidade, status ou validade de item da despensa' })
  updatePantryItem(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Body() dto: UpdatePantryItemDto,
  ) {
    return this.marketPrep.updatePantryItem(userId, id, dto);
  }

  @Delete('pantry/:id')
  @ApiOperation({ summary: 'Remover item da despensa' })
  removePantryItem(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.marketPrep.removePantryItem(userId, id);
  }

  @Get('shopping-list')
  @ApiOperation({
    summary: 'Obter lista de compras semanal por setor sem o que há na despensa (Item 8)',
  })
  getShoppingList(@CurrentUser() userId: string, @Query('weekStart') weekStart?: string) {
    return this.marketPrep.getShoppingList(userId, weekStart);
  }

  @Post('shopping-list/generate')
  @ApiOperation({ summary: 'Regerar lista de compras a partir do cardápio e da despensa atuais' })
  generateShoppingList(@CurrentUser() userId: string, @Body() dto: GenerateShoppingListDto) {
    return this.marketPrep.generateShoppingList(userId, dto.weekStart);
  }

  @Post('shopping-list/items')
  @ApiOperation({ summary: 'Adicionar item manual à lista de compras' })
  addShoppingItem(@CurrentUser() userId: string, @Body() dto: AddShoppingItemDto) {
    return this.marketPrep.addManualShoppingItem(userId, dto);
  }

  @Patch('shopping-list/items/:itemId')
  @ApiOperation({ summary: 'Marcar item comprado e opcionalmente enviar para a despensa' })
  updateShoppingItem(
    @CurrentUser() userId: string,
    @Param('itemId') itemId: string,
    @Body() dto: UpdateShoppingItemDto,
  ) {
    return this.marketPrep.updateShoppingItem(userId, itemId, dto);
  }

  @Delete('shopping-list/items/:itemId')
  @ApiOperation({ summary: 'Remover item da lista de compras' })
  removeShoppingItem(
    @CurrentUser() userId: string,
    @Param('itemId') itemId: string,
    @Query('weekStart') weekStart?: string,
  ) {
    return this.marketPrep.removeShoppingItem(userId, itemId, weekStart);
  }

  @Get('prep-plan')
  @ApiOperation({ summary: 'Obter plano do Dia de Cozinhar e lembretes na véspera (Itens 10 e 11)' })
  getBatchPrep(@CurrentUser() userId: string, @Query('weekStart') weekStart?: string) {
    return this.marketPrep.getBatchPrepPlan(userId, weekStart);
  }

  @Post('prep-plan/generate')
  @ApiOperation({ summary: 'Gerar sequência do lote, geladeira/congelador e lembretes da véspera' })
  generateBatchPrep(@CurrentUser() userId: string, @Body() dto: GenerateBatchPrepDto) {
    return this.marketPrep.generateBatchPrepPlan(userId, dto);
  }

  @Post('prep-plan/reserve-routine')
  @ApiOperation({ summary: 'Reservar o bloco de Dia de Cozinhar na Rotina Invisível (Item 10)' })
  reservePrepInRoutine(@CurrentUser() userId: string, @Body() dto: ReservePrepBlockDto) {
    return this.marketPrep.reservePrepInRoutine(userId, dto);
  }

  @Patch('prep-plan/steps/:stepId')
  @ApiOperation({ summary: 'Marcar passo do Dia de Cozinhar como feito ou pendente' })
  togglePrepStep(
    @CurrentUser() userId: string,
    @Param('stepId') stepId: string,
    @Body() dto: UpdatePrepStepDto,
  ) {
    return this.marketPrep.togglePrepStep(userId, stepId, dto.done, dto.weekStart);
  }

  @Patch('prep-plan/reminders/:reminderId')
  @ApiOperation({ summary: 'Atualizar status de lembrete de logística na véspera (Item 11)' })
  updateReminder(
    @CurrentUser() userId: string,
    @Param('reminderId') reminderId: string,
    @Body() dto: UpdateKitchenReminderDto,
  ) {
    return this.marketPrep.updateReminderStatus(userId, reminderId, dto.status, dto.weekStart);
  }

  @Post('prep-plan/reminders')
  @ApiOperation({ summary: 'Adicionar lembrete de logística customizado na véspera' })
  addReminder(@CurrentUser() userId: string, @Body() dto: AddKitchenReminderDto) {
    return this.marketPrep.addCustomReminder(userId, dto);
  }
}
