import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import {
  AddMesocycleDto,
  CreateExerciseDto,
  CreateMacrocycleDto,
  CreateMicrocycleSessionDto,
  RescheduleSessionDto,
  ReserveSessionRoutineDto,
  UpdateExerciseDto,
  UpdateMacrocycleDto,
  UpdateMesocycleWeekDto,
  UpdateMicrocycleSessionDto,
} from './training.dto';
import { TrainingService } from './training.service';

@ApiTags('training')
@Controller('training')
export class TrainingController {
  constructor(private readonly training: TrainingService) {}

  @Get('exercises')
  @ApiOperation({
    summary: 'Listar catálogo de exercícios com grupo muscular, equipamento e substitutos',
  })
  listExercises(
    @CurrentUser() userId: string,
    @Query('muscleGroup') muscleGroup?: string,
    @Query('equipment') equipment?: string,
    @Query('q') q?: string,
  ) {
    return this.training.listExercises(userId, { muscleGroup, equipment, q });
  }

  @Post('exercises/seed')
  @ApiOperation({ summary: 'Carregar catálogo base brasileiro de exercícios sem duplicar' })
  seedExercises(@CurrentUser() userId: string) {
    return this.training.seedExercises(userId);
  }

  @Post('exercises')
  @ApiOperation({ summary: 'Adicionar exercício ao catálogo' })
  createExercise(@CurrentUser() userId: string, @Body() dto: CreateExerciseDto) {
    return this.training.createExercise(userId, dto);
  }

  @Patch('exercises/:id')
  @ApiOperation({ summary: 'Atualizar exercício do catálogo' })
  updateExercise(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateExerciseDto,
  ) {
    return this.training.updateExercise(userId, id, dto);
  }

  @Delete('exercises/:id')
  @ApiOperation({ summary: 'Remover exercício do catálogo' })
  removeExercise(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.training.removeExercise(userId, id);
  }

  @Get('macrocycles')
  @ApiOperation({ summary: 'Listar macrociclos de treino com seus mesociclos e semanas' })
  listMacrocycles(@CurrentUser() userId: string) {
    return this.training.listMacrocycles(userId);
  }

  @Post('macrocycles')
  @ApiOperation({ summary: 'Criar macrociclo de treino com objetivo e data-alvo (Item 20)' })
  createMacrocycle(@CurrentUser() userId: string, @Body() dto: CreateMacrocycleDto) {
    return this.training.createMacrocycle(userId, dto);
  }

  @Patch('macrocycles/:id')
  @ApiOperation({ summary: 'Atualizar macrociclo ou defini-lo como ativo' })
  updateMacrocycle(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateMacrocycleDto,
  ) {
    return this.training.updateMacrocycle(userId, id, dto);
  }

  @Delete('macrocycles/:id')
  @ApiOperation({ summary: 'Excluir macrociclo' })
  removeMacrocycle(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.training.removeMacrocycle(userId, id);
  }

  @Post('macrocycles/:id/mesocycles')
  @ApiOperation({ summary: 'Adicionar mesociclo com foco, volume/intensidade e semana leve (Item 21)' })
  addMesocycle(@CurrentUser() userId: string, @Param('id') id: string, @Body() dto: AddMesocycleDto) {
    return this.training.addMesocycle(userId, id, dto);
  }

  @Patch('macrocycles/:id/mesocycles/:mesoId/weeks/:weekNumber')
  @ApiOperation({ summary: 'Ajustar intensidade, volume ou semana leve de uma semana do mesociclo' })
  updateMesocycleWeek(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Param('mesoId') mesoId: string,
    @Param('weekNumber', ParseIntPipe) weekNumber: number,
    @Body() dto: UpdateMesocycleWeekDto,
  ) {
    return this.training.updateMesocycleWeek(userId, id, mesoId, weekNumber, dto);
  }

  @Delete('macrocycles/:id/mesocycles/:mesoId')
  @ApiOperation({ summary: 'Remover mesociclo de um macrociclo' })
  removeMesocycle(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Param('mesoId') mesoId: string,
  ) {
    return this.training.removeMesocycle(userId, id, mesoId);
  }

  @Get('microcycles/week')
  @ApiOperation({ summary: 'Obter microciclo semanal com sessões encaixadas na rotina (Item 22)' })
  getMicrocycleWeek(@CurrentUser() userId: string, @Query('weekStart') weekStart?: string) {
    return this.training.getMicrocycleWeek(userId, weekStart);
  }

  @Post('microcycles/week/sessions')
  @ApiOperation({ summary: 'Agendar sessão no microciclo usando janela livre da Rotina Invisível' })
  addSession(@CurrentUser() userId: string, @Body() dto: CreateMicrocycleSessionDto) {
    return this.training.addMicrocycleSession(userId, dto);
  }

  @Patch('microcycles/week/sessions/:sessionId')
  @ApiOperation({ summary: 'Atualizar sessão do microciclo (exercícios, status, notas)' })
  updateSession(
    @CurrentUser() userId: string,
    @Param('sessionId') sessionId: string,
    @Body() dto: UpdateMicrocycleSessionDto,
  ) {
    return this.training.updateMicrocycleSession(userId, sessionId, dto);
  }

  @Post('microcycles/week/sessions/:sessionId/reschedule')
  @ApiOperation({ summary: 'Remarcar sessão respeitando descanso muscular de 48h (Item 22)' })
  rescheduleSession(
    @CurrentUser() userId: string,
    @Param('sessionId') sessionId: string,
    @Body() dto: RescheduleSessionDto,
  ) {
    return this.training.rescheduleSession(userId, sessionId, dto);
  }

  @Post('microcycles/week/sessions/:sessionId/reserve-routine')
  @ApiOperation({ summary: 'Reservar sessão como compromisso com hora na Rotina Invisível' })
  reserveSession(
    @CurrentUser() userId: string,
    @Param('sessionId') sessionId: string,
    @Body() dto: ReserveSessionRoutineDto,
  ) {
    return this.training.reserveSessionInRoutine(userId, sessionId, dto.weekStart);
  }

  @Delete('microcycles/week/sessions/:sessionId')
  @ApiOperation({ summary: 'Remover sessão do microciclo' })
  removeSession(
    @CurrentUser() userId: string,
    @Param('sessionId') sessionId: string,
    @Query('weekStart') weekStart?: string,
  ) {
    return this.training.removeMicrocycleSession(userId, sessionId, weekStart);
  }

  @Get('day-impact')
  @ApiOperation({
    summary: 'Calcular impacto do treino na capacidade e Energia do dia (Item 29)',
  })
  getDayImpact(@CurrentUser() userId: string, @Query('date') date?: string) {
    return this.training.getDayImpact(userId, date);
  }

  @Post('microcycles/week/rest-day')
  @ApiOperation({
    summary: 'Confirmar dia de descanso planejado como parte do ciclo (Item 32)',
  })
  markRestDayDone(@CurrentUser() userId: string, @Body() body: { date?: string; note?: string }) {
    return this.training.markRestDayDone(userId, body?.date, body?.note);
  }

  @Get('export')
  @ApiOperation({ summary: 'Exportar todos os dados do Campo de Treino (Item 36)' })
  exportAll(@CurrentUser() userId: string) {
    return this.training.exportAllData(userId);
  }

  @Delete('data')
  @ApiOperation({ summary: 'Apagar todos os dados do Campo de Treino (Item 36)' })
  deleteAll(@CurrentUser() userId: string) {
    return this.training.deleteAllData(userId);
  }
}
