import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { LogStudySessionDto, RequestCopingDto, SaveModuleNotesDto } from './academy-focus.dto';
import { AcademyFocusService } from './academy-focus.service';

@ApiTags('academy')
@Controller('academy')
export class AcademyFocusController {
  constructor(private readonly focus: AcademyFocusService) {}

  @Get('tracks/:id/modules/:moduleId/study-state')
  @ApiOperation({
    summary: 'Consultar notas rápidas, sessões recentes e radar de bloqueios/fadiga do módulo',
  })
  getStudyState(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Param('moduleId') moduleId: string,
  ) {
    return this.focus.getModuleStudyState(userId, id, moduleId);
  }

  @Patch('tracks/:id/modules/:moduleId/notes')
  @ApiOperation({ summary: 'Salvar notas rápidas do módulo no Modo de Estudo Minimalista' })
  saveNotes(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Param('moduleId') moduleId: string,
    @Body() dto: SaveModuleNotesDto,
  ) {
    return this.focus.saveQuickNotes(userId, id, moduleId, dto.notes);
  }

  @Post('tracks/:id/modules/:moduleId/sessions')
  @ApiOperation({
    summary: 'Registrar sessão de estudo (Pomodoro + RPE + notas) e atualizar detecção de fadiga',
  })
  logSession(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Param('moduleId') moduleId: string,
    @Body() dto: LogStudySessionDto,
  ) {
    return this.focus.logSession(userId, id, moduleId, dto);
  }

  @Post('tracks/:id/modules/:moduleId/coping')
  @ApiOperation({
    summary:
      'Gerar intervenção tutorada antiprocrastinação (micro-exercício 2 min, exemplo pronto ou pausa ativa)',
  })
  requestCoping(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Param('moduleId') moduleId: string,
    @Body() dto: RequestCopingDto,
  ) {
    return this.focus.requestCoping(userId, id, moduleId, dto);
  }
}
