import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { CreatePainLogDto, CreateWorkoutLogDto, ProgressionPreviewDto } from './training-workout.dto';
import { TrainingWorkoutService } from './training-workout.service';

@ApiTags('training')
@Controller('training')
export class TrainingWorkoutController {
  constructor(private readonly workouts: TrainingWorkoutService) {}

  @Get('workouts')
  @ApiOperation({ summary: 'Listar sessões de treino e cardio registradas (Itens 24 e 27)' })
  listWorkouts(@CurrentUser() userId: string, @Query('limit') limit?: string) {
    const parsed = limit ? Number(limit) : 30;
    return this.workouts.listWorkouts(userId, Number.isFinite(parsed) ? parsed : 30);
  }

  @Post('workouts')
  @ApiOperation({
    summary: 'Salvar sessão de academia ou cardio (idempotente por clientId para fila offline)',
  })
  createWorkout(@CurrentUser() userId: string, @Body() dto: CreateWorkoutLogDto) {
    return this.workouts.createWorkout(userId, dto);
  }

  @Delete('workouts/:id')
  @ApiOperation({ summary: 'Remover registro de sessão de treino' })
  removeWorkout(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.workouts.removeWorkout(userId, id);
  }

  @Post('progression/preview')
  @ApiOperation({
    summary: 'Calcular última marca e sugestões de progressão com regra visível (Itens 24 e 25)',
  })
  previewProgression(@CurrentUser() userId: string, @Body() dto: ProgressionPreviewDto) {
    return this.workouts.previewProgression(userId, dto);
  }

  @Get('analytics')
  @ApiOperation({
    summary:
      'Volume semanal por grupo muscular, recordes (PRs), evolução e resumo de cardio (Itens 26 e 27)',
  })
  getAnalytics(@CurrentUser() userId: string, @Query('weekStart') weekStart?: string) {
    return this.workouts.getAnalytics(userId, weekStart);
  }

  @Get('pain-logs')
  @ApiOperation({ summary: 'Listar registros de dor ou desconforto (Item 28)' })
  listPainLogs(@CurrentUser() userId: string, @Query('limit') limit?: string) {
    const parsed = limit ? Number(limit) : 30;
    return this.workouts.listPainLogs(userId, Number.isFinite(parsed) ? parsed : 30);
  }

  @Post('pain-logs')
  @ApiOperation({
    summary: 'Registrar dor/desconforto e receber orientação segura sem diagnóstico (Item 28)',
  })
  createPainLog(@CurrentUser() userId: string, @Body() dto: CreatePainLogDto) {
    return this.workouts.createPainLog(userId, dto);
  }

  @Delete('pain-logs/:id')
  @ApiOperation({ summary: 'Remover registro de dor/desconforto' })
  removePainLog(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.workouts.removePainLog(userId, id);
  }
}
