import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import {
  CreateRecipeDto,
  RepeatWeekPlanDto,
  SaveMealPlanTemplateDto,
  SyncWeekRoutineDto,
  TogglePlanBDto,
  UpdateMealSlotDto,
  UpdateRecipeDto,
  UpsertHealthProfileDto,
} from './nutrition.dto';
import { NutritionService } from './nutrition.service';

@ApiTags('nutrition')
@Controller('nutrition')
export class NutritionController {
  constructor(private readonly nutrition: NutritionService) {}

  @Get('profile')
  @ApiOperation({ summary: 'Obter perfil de alimentação, treino e privacidade (Fase 19)' })
  getProfile(@CurrentUser() userId: string) {
    return this.nutrition.getProfile(userId);
  }

  @Put('profile')
  @ApiOperation({ summary: 'Salvar perfil alimentar/treino, alergias, horários padrão e privacidade' })
  upsertProfile(@CurrentUser() userId: string, @Body() dto: UpsertHealthProfileDto) {
    return this.nutrition.upsertProfile(userId, dto);
  }

  @Get('recipes')
  @ApiOperation({ summary: 'Listar receitas da Cozinha com filtros de logística e Plano B' })
  listRecipes(
    @CurrentUser() userId: string,
    @Query('mealType') mealType?: string,
    @Query('isPlanB') isPlanB?: string,
    @Query('portable') portable?: string,
    @Query('canFreeze') canFreeze?: string,
    @Query('q') q?: string,
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.nutrition.listRecipes(userId, {
      mealType,
      isPlanB: isPlanB === 'true',
      portable: portable === 'true',
      canFreeze: canFreeze === 'true',
      q,
      includeArchived: includeArchived === 'true',
    });
  }

  @Post('recipes')
  @ApiOperation({ summary: 'Criar nova receita com ingredientes, validade, congelamento e marmita' })
  createRecipe(@CurrentUser() userId: string, @Body() dto: CreateRecipeDto) {
    return this.nutrition.createRecipe(userId, dto);
  }

  @Patch('recipes/:id')
  @ApiOperation({ summary: 'Atualizar receita existente' })
  updateRecipe(@CurrentUser() userId: string, @Param('id') id: string, @Body() dto: UpdateRecipeDto) {
    return this.nutrition.updateRecipe(userId, id, dto);
  }

  @Delete('recipes/:id')
  @ApiOperation({ summary: 'Excluir receita' })
  removeRecipe(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.nutrition.removeRecipe(userId, id);
  }

  @Get('meal-plans/week')
  @ApiOperation({ summary: 'Obter cardápio da semana montado sobre a Rotina Invisível' })
  getWeekPlan(@CurrentUser() userId: string, @Query('weekStart') weekStart?: string) {
    return this.nutrition.getWeekPlan(userId, weekStart);
  }

  @Post('meal-plans/week/sync-routine')
  @ApiOperation({
    summary: 'Sincronizar local, tempo livre e aquecimento do cardápio com a Rotina Invisível',
  })
  syncWeekRoutine(@CurrentUser() userId: string, @Body() dto: SyncWeekRoutineDto) {
    return this.nutrition.syncWeekWithRoutine(userId, dto.weekStart);
  }

  @Patch('meal-plans/week/slots/:slotId')
  @ApiOperation({ summary: 'Editar uma refeição, Plano B ou contexto logístico no cardápio' })
  updateMealSlot(
    @CurrentUser() userId: string,
    @Param('slotId') slotId: string,
    @Body() dto: UpdateMealSlotDto,
  ) {
    return this.nutrition.updateMealSlot(userId, slotId, dto);
  }

  @Post('meal-plans/week/slots/:slotId/toggle-plan-b')
  @ApiOperation({ summary: 'Alternar em 1 toque entre a refeição planejada e o Plano B' })
  togglePlanB(
    @CurrentUser() userId: string,
    @Param('slotId') slotId: string,
    @Body() dto: TogglePlanBDto,
  ) {
    return this.nutrition.toggleSlotPlanB(userId, slotId, dto.weekStart);
  }

  @Post('meal-plans/week/repeat')
  @ApiOperation({ summary: 'Repetir a semana anterior ou aplicar um cardápio salvo' })
  repeatWeekPlan(@CurrentUser() userId: string, @Body() dto: RepeatWeekPlanDto) {
    return this.nutrition.repeatWeekPlan(userId, dto);
  }

  @Get('meal-plans/templates')
  @ApiOperation({ summary: 'Listar cardápios salvos reutilizáveis' })
  listTemplates(@CurrentUser() userId: string) {
    return this.nutrition.listTemplates(userId);
  }

  @Post('meal-plans/templates')
  @ApiOperation({ summary: 'Salvar o cardápio da semana atual como modelo reutilizável' })
  saveTemplate(@CurrentUser() userId: string, @Body() dto: SaveMealPlanTemplateDto) {
    return this.nutrition.saveTemplateFromWeek(userId, dto);
  }

  @Delete('meal-plans/templates/:id')
  @ApiOperation({ summary: 'Excluir um cardápio salvo' })
  removeTemplate(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.nutrition.removeTemplate(userId, id);
  }

  @Get('export')
  @ApiOperation({ summary: 'Exportar todos os dados de alimentação e perfil (Item 36)' })
  exportAllData(@CurrentUser() userId: string) {
    return this.nutrition.exportAllData(userId);
  }

  @Delete('data')
  @ApiOperation({ summary: 'Apagar todos os dados de alimentação e perfil do usuário (Item 36)' })
  deleteAllData(@CurrentUser() userId: string) {
    return this.nutrition.deleteAllData(userId);
  }
}
