import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoutineService } from './routine.service';
import {
  ApplyTemplateDto,
  BudgetQueryDto,
  CreateRoutineBlockDto,
  ExceptionDto,
  UpdateRoutineBlockDto,
  WeeklyQueryDto,
} from './dto/routine.dto';

@ApiTags('routine')
@Controller('routine')
export class RoutineController {
  constructor(private readonly routine: RoutineService) {}

  // as rotas fixas vêm antes das com `:userId` para não serem tomadas por ele
  @Get('templates')
  @ApiOperation({ summary: 'Modelos prontos de rotina (Estudante, Trabalho, Em branco)' })
  templates() {
    return this.routine.templates();
  }

  @Get(':userId')
  @ApiOperation({ summary: 'Listar os blocos da Rotina Invisível' })
  list(@Param('userId') userId: string) {
    return this.routine.list(userId);
  }

  @Post(':userId')
  @ApiOperation({
    summary: 'Criar um bloco da rotina (sono, refeição, deslocamento, aula, trabalho...)',
  })
  create(@Param('userId') userId: string, @Body() dto: CreateRoutineBlockDto) {
    return this.routine.create(userId, dto);
  }

  @Post(':userId/template')
  @ApiOperation({ summary: 'Aplicar um modelo pronto (com rotina existente, só com replace)' })
  applyTemplate(@Param('userId') userId: string, @Body() dto: ApplyTemplateDto) {
    return this.routine.applyTemplate(userId, dto.templateId, dto.replace === true);
  }

  @Get(':userId/budget')
  @ApiOperation({ summary: 'Orçamento do dia: rotina, janelas livres, folga e capacidade' })
  budget(@Param('userId') userId: string, @Query() query: BudgetQueryDto) {
    return this.routine.budget(userId, query.date, query.plannedMinutes);
  }

  @Get(':userId/weekly')
  @ApiOperation({ summary: 'Quanto cabe planejar nos próximos 7 dias' })
  weekly(@Param('userId') userId: string, @Query() query: WeeklyQueryDto) {
    return this.routine.weekly(userId, query.date);
  }

  @Patch(':userId/:id')
  @ApiOperation({ summary: 'Editar um bloco da rotina' })
  update(@Param('userId') userId: string, @Param('id') id: string, @Body() dto: UpdateRoutineBlockDto) {
    return this.routine.update(userId, id, dto);
  }

  @Delete(':userId/:id')
  @ApiOperation({ summary: 'Apagar um bloco da rotina' })
  remove(@Param('userId') userId: string, @Param('id') id: string) {
    return this.routine.remove(userId, id);
  }

  @Post(':userId/:id/exceptions')
  @ApiOperation({ summary: 'Pular a ocorrência que começa num dia (feriado, falta de aula)' })
  addException(@Param('userId') userId: string, @Param('id') id: string, @Body() dto: ExceptionDto) {
    return this.routine.addException(userId, id, dto.date);
  }

  @Delete(':userId/:id/exceptions/:date')
  @ApiOperation({ summary: 'Voltar a valer a ocorrência de um dia' })
  removeException(
    @Param('userId') userId: string,
    @Param('id') id: string,
    @Param('date') date: string,
  ) {
    return this.routine.removeException(userId, id, date);
  }
}
