import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { CreateBodyMeasurementDto, UpsertWeeklyHealthReviewDto } from './nutrition-review.dto';
import { NutritionReviewService } from './nutrition-review.service';

@ApiTags('nutrition')
@Controller('nutrition')
export class NutritionReviewController {
  constructor(private readonly reviews: NutritionReviewService) {}

  @Get('cycle-sync')
  @ApiOperation({
    summary:
      'Sincronia cardápio × ciclo de treino: preparo extra antes de semanas pesadas e refeições perto do treino (Item 30)',
  })
  getCycleSync(@CurrentUser() userId: string, @Query('weekStart') weekStart?: string) {
    return this.reviews.getCycleSync(userId, weekStart);
  }

  @Get('weekly-reviews')
  @ApiOperation({ summary: 'Listar revisões semanais de 5 minutos (Item 34)' })
  listWeeklyReviews(@CurrentUser() userId: string, @Query('limit') limit?: string) {
    const parsed = limit ? Number(limit) : 12;
    return this.reviews.listWeeklyReviews(userId, Number.isFinite(parsed) ? parsed : 12);
  }

  @Put('weekly-reviews/:weekStart')
  @ApiOperation({
    summary: 'Salvar revisão semanal em 5 minutos com bloqueios e 1 ajuste (Item 34)',
  })
  saveWeeklyReview(
    @CurrentUser() userId: string,
    @Param('weekStart') weekStart: string,
    @Body() dto: UpsertWeeklyHealthReviewDto,
  ) {
    return this.reviews.saveWeeklyReview(userId, weekStart, dto);
  }

  @Get('measurements')
  @ApiOperation({
    summary: 'Listar medidas corporais opcionais em tendência neutra (Item 35)',
  })
  listMeasurements(@CurrentUser() userId: string, @Query('limit') limit?: string) {
    const parsed = limit ? Number(limit) : 40;
    return this.reviews.listMeasurements(userId, Number.isFinite(parsed) ? parsed : 40);
  }

  @Post('measurements')
  @ApiOperation({ summary: 'Registrar medida corporal opcional (Item 35)' })
  addMeasurement(@CurrentUser() userId: string, @Body() dto: CreateBodyMeasurementDto) {
    return this.reviews.addMeasurement(userId, dto);
  }

  @Delete('measurements/:id')
  @ApiOperation({ summary: 'Remover registro de medida corporal' })
  removeMeasurement(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.reviews.removeMeasurement(userId, id);
  }
}
