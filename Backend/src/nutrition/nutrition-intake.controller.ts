import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import {
  CreateMealLogDto,
  LogFromSlotDto,
  ParseFreeTextMealDto,
  SaveCustomFoodDto,
  UpdateMealLogPortionDto,
} from './nutrition-intake.dto';
import { NutritionIntakeService } from './nutrition-intake.service';

@ApiTags('nutrition')
@Controller('nutrition')
export class NutritionIntakeController {
  constructor(private readonly intake: NutritionIntakeService) {}

  @Get('foods')
  @ApiOperation({
    summary: 'Buscar alimentos na base brasileira TACO (NEPA/UNICAMP) e cadastros pessoais (Item 14)',
  })
  searchFoods(
    @CurrentUser() userId: string,
    @Query('q') q?: string,
    @Query('category') category?: string,
  ) {
    return this.intake.searchFoods(userId, q, category);
  }

  @Post('foods')
  @ApiOperation({
    summary: 'Salvar alimento personalizado ou correção manual de código de barras (Item 15)',
  })
  saveFood(@CurrentUser() userId: string, @Body() dto: SaveCustomFoodDto) {
    return this.intake.saveCustomFood(userId, dto);
  }

  @Get('foods/barcode/:barcode')
  @ApiOperation({
    summary: 'Consultar código de barras no Open Food Facts com origem do dado (Item 15)',
  })
  lookupBarcode(@CurrentUser() userId: string, @Param('barcode') barcode: string) {
    return this.intake.lookupBarcode(userId, barcode);
  }

  @Post('logs/parse-text')
  @ApiOperation({
    summary: 'Interpretar texto livre em rascunho editável (sem salvar antes de confirmar — Item 16)',
  })
  parseText(@CurrentUser() userId: string, @Body() dto: ParseFreeTextMealDto) {
    return this.intake.parseFreeTextMeal(userId, dto.text);
  }

  @Post('logs/from-slot')
  @ApiOperation({ summary: 'Registrar em 1 toque que a pessoa comeu o planejado do cardápio (Item 13)' })
  logFromSlot(@CurrentUser() userId: string, @Body() dto: LogFromSlotDto) {
    return this.intake.logFromPlannedSlot(userId, dto);
  }

  @Get('logs')
  @ApiOperation({ summary: 'Listar registros alimentares de um dia' })
  listLogs(@CurrentUser() userId: string, @Query('date') date?: string) {
    return this.intake.listLogsForDate(userId, date);
  }

  @Post('logs')
  @ApiOperation({ summary: 'Salvar registro alimentar confirmado pela pessoa' })
  createLog(@CurrentUser() userId: string, @Body() dto: CreateMealLogDto) {
    return this.intake.createMealLog(userId, dto);
  }

  @Patch('logs/:id')
  @ApiOperation({ summary: 'Ajustar porção (0.5x a 2x) ou trocar título/nota de um registro (Item 13)' })
  updateLog(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateMealLogPortionDto,
  ) {
    return this.intake.updateMealLogPortion(userId, id, dto);
  }

  @Delete('logs/:id')
  @ApiOperation({ summary: 'Remover registro alimentar' })
  removeLog(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.intake.removeMealLog(userId, id);
  }

  @Get('summary/day')
  @ApiOperation({
    summary:
      'Resumo do dia: planejado vs. comido contra faixas, com "sem dado" em dias vazios (Itens 17 e 19)',
  })
  dailySummary(@CurrentUser() userId: string, @Query('date') date?: string) {
    return this.intake.getDailySummary(userId, date);
  }

  @Get('summary/week-micros')
  @ApiOperation({
    summary:
      'Média semanal de micronutrientes com % de dado confiável e sem apontar deficiência (Item 18)',
  })
  weeklyMicros(@CurrentUser() userId: string, @Query('weekStart') weekStart?: string) {
    return this.intake.getWeeklyMicronutrients(userId, weekStart);
  }
}
