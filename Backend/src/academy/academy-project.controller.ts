import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { StartStudyProjectDto, SyncStudyProjectDto } from './academy.dto';
import { AcademyProjectService } from './academy-project.service';

/** O projeto de estudo (Fase 18, itens 26 a 30). */
@ApiTags('academy')
@Controller('academy')
export class AcademyProjectController {
  constructor(private readonly study: AcademyProjectService) {}

  @Get('projects/:projectId')
  @ApiOperation({ summary: 'Dizer se o projeto é de estudo e o que mudaria na trilha dele' })
  view(@CurrentUser() userId: string, @Param('projectId') projectId: string) {
    return this.study.view(userId, projectId);
  }

  @Post('projects/:projectId/track')
  @ApiOperation({ summary: 'Confirmar o projeto de estudo e criar a trilha pelo plano' })
  start(
    @CurrentUser() userId: string,
    @Param('projectId') projectId: string,
    @Body() dto: StartStudyProjectDto,
  ) {
    return this.study.start(userId, projectId, dto);
  }

  @Delete('projects/:projectId/track')
  @ApiOperation({ summary: 'Soltar a trilha do projeto, sem apagar nada' })
  release(@CurrentUser() userId: string, @Param('projectId') projectId: string) {
    return this.study.release(userId, projectId);
  }

  @Post('projects/:projectId/sync')
  @ApiOperation({ summary: 'Trazer para a trilha o que mudou no projeto' })
  sync(
    @CurrentUser() userId: string,
    @Param('projectId') projectId: string,
    @Body() dto: SyncStudyProjectDto,
  ) {
    return this.study.sync(userId, projectId, dto.fingerprint);
  }

  @Post('projects/:projectId/bring-back')
  @ApiOperation({ summary: 'Voltar a oferecer o que a pessoa tirou da trilha' })
  bringBack(@CurrentUser() userId: string, @Param('projectId') projectId: string) {
    return this.study.bringBack(userId, projectId);
  }

  @Post('projects/:projectId/decline')
  @ApiOperation({ summary: 'Dizer que o projeto não é de estudo' })
  decline(@CurrentUser() userId: string, @Param('projectId') projectId: string) {
    return this.study.decline(userId, projectId);
  }

  @Get('task-links')
  @ApiOperation({ summary: 'Os módulos ligados a tarefas e pacotes, para a tarefa abrir o estudo' })
  taskLinks(@CurrentUser() userId: string) {
    return this.study.taskLinks(userId);
  }

  @Get('tracks/:id/project')
  @ApiOperation({ summary: 'Prazo, ritmo, tempo por módulo e materiais do projeto ligado à trilha' })
  trackProject(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.study.trackView(userId, id);
  }
}
