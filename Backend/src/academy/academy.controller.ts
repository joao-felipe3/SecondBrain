import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import {
  AddStudyModuleDto,
  AddStudyResourceDto,
  AskTutorDto,
  CreateStudyTrackDto,
  GenerateRoadmapDto,
  GenerateSummaryDto,
  ReorderModulesDto,
  UpdatePrerequisiteDto,
  UpdateStudyModuleDto,
  UpdateStudyTrackDto,
} from './academy.dto';
import { AcademyFlashcardsService } from './academy-flashcards.service';
import { AcademyFocusService } from './academy-focus.service';
import { AcademyPlannerService } from './academy-planner.service';
import { AcademyProjectProgressService } from './academy-project-progress.service';
import { AcademyQuizService } from './academy-quiz.service';
import { AcademyResearchService } from './academy-research.service';
import { AcademyService } from './academy.service';
import { AcademyTutorService } from './academy-tutor.service';

@ApiTags('academy')
@Controller('academy')
export class AcademyController {
  constructor(
    private readonly academy: AcademyService,
    private readonly planner: AcademyPlannerService,
    private readonly research: AcademyResearchService,
    private readonly tutor: AcademyTutorService,
    private readonly flashcards: AcademyFlashcardsService,
    private readonly quizzes: AcademyQuizService,
    private readonly focus: AcademyFocusService,
    private readonly projectProgress: AcademyProjectProgressService,
  ) {}

  @Get('deep-research/status')
  @ApiOperation({ summary: 'Consultar disponibilidade, reserva estimada e teto da Pesquisa Profunda' })
  deepResearchStatus() {
    return this.research.getDeepResearchStatus();
  }

  @Get('outline')
  @ApiOperation({ summary: 'Nomes das trilhas e dos módulos, para ligar notas' })
  outline(@CurrentUser() userId: string) {
    return this.academy.outline(userId);
  }

  @Get('tracks')
  @ApiOperation({ summary: 'Listar trilhas de estudo da Academia dos Sábios' })
  listTracks(@CurrentUser() userId: string, @Query('includeArchived') includeArchived?: string) {
    return this.academy.list(userId, includeArchived === 'true');
  }

  @Post('tracks')
  @ApiOperation({ summary: 'Criar nova trilha de estudo com configuração de tutor e privacidade' })
  createTrack(@CurrentUser() userId: string, @Body() dto: CreateStudyTrackDto) {
    return this.academy.create(userId, dto);
  }

  @Get('tracks/:id')
  @ApiOperation({ summary: 'Detalhar uma trilha de estudo com pré-requisitos e roadmap' })
  getTrack(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.academy.getById(userId, id);
  }

  @Patch('tracks/:id')
  @ApiOperation({ summary: 'Atualizar dados da trilha, tutor ou chaves de privacidade' })
  updateTrack(@CurrentUser() userId: string, @Param('id') id: string, @Body() dto: UpdateStudyTrackDto) {
    return this.academy.update(userId, id, dto);
  }

  @Delete('tracks/:id')
  @ApiOperation({ summary: 'Excluir uma trilha de estudo' })
  async removeTrack(@CurrentUser() userId: string, @Param('id') id: string) {
    await Promise.all([
      this.tutor.clearMessages(userId, id),
      this.flashcards.clearTrack(userId, id),
      this.quizzes.clearTrack(userId, id),
      this.focus.clearTrack(userId, id),
    ]);
    return this.academy.remove(userId, id);
  }

  @Post('tracks/:id/plan')
  @ApiOperation({
    summary: 'Mapear pré-requisitos (com aquecimento) e gerar roadmap sequencial (IA ou local)',
  })
  planTrack(@CurrentUser() userId: string, @Param('id') id: string, @Body() dto: GenerateRoadmapDto) {
    return this.planner.planTrack(userId, id, dto.preserveCompleted ?? true);
  }

  @Post('tracks/:id/deep-research')
  @ApiOperation({ summary: 'Iniciar Pesquisa Profunda autônoma (Deep Research) sobre a trilha' })
  startDeepResearch(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.research.startDeepResearch(userId, id);
  }

  @Post('tracks/:id/deep-research/resume')
  @ApiOperation({ summary: 'Retomar acompanhamento de uma Pesquisa Profunda em andamento' })
  resumeDeepResearch(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.research.resumeDeepResearch(userId, id);
  }

  @Post('tracks/:id/modules')
  @ApiOperation({ summary: 'Adicionar um módulo manual ao roadmap da trilha' })
  addModule(@CurrentUser() userId: string, @Param('id') id: string, @Body() dto: AddStudyModuleDto) {
    return this.academy.addModule(userId, id, dto);
  }

  @Patch('tracks/:id/modules/reorder')
  @ApiOperation({ summary: 'Reordenar módulos do roadmap' })
  reorderModules(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Body() dto: ReorderModulesDto,
  ) {
    return this.academy.reorderModules(userId, id, dto.moduleIds);
  }

  @Patch('tracks/:id/modules/:moduleId')
  @ApiOperation({ summary: 'Atualizar um módulo; o status muda também a tarefa ligada a ele' })
  updateModule(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Param('moduleId') moduleId: string,
    @Body() dto: UpdateStudyModuleDto,
  ) {
    return this.projectProgress.updateModule(userId, id, moduleId, dto);
  }

  @Delete('tracks/:id/modules/:moduleId')
  @ApiOperation({ summary: 'Remover um módulo do roadmap' })
  removeModule(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Param('moduleId') moduleId: string,
  ) {
    return this.academy.removeModule(userId, id, moduleId);
  }

  @Post('tracks/:id/modules/:moduleId/curate')
  @ApiOperation({ summary: 'Curar links gratuitos verificados na web para o módulo' })
  curateModule(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Param('moduleId') moduleId: string,
  ) {
    return this.research.curateModuleResources(userId, id, moduleId);
  }

  @Post('tracks/:id/modules/:moduleId/resources')
  @ApiOperation({ summary: 'Adicionar um link de estudo manualmente ao módulo' })
  addResource(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Param('moduleId') moduleId: string,
    @Body() dto: AddStudyResourceDto,
  ) {
    return this.research.addManualResource(userId, id, moduleId, dto);
  }

  @Delete('tracks/:id/modules/:moduleId/resources/:resourceId')
  @ApiOperation({ summary: 'Remover um link de estudo do módulo' })
  removeResource(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Param('moduleId') moduleId: string,
    @Param('resourceId') resourceId: string,
  ) {
    return this.research.removeResource(userId, id, moduleId, resourceId);
  }

  @Post('tracks/:id/modules/:moduleId/summary')
  @ApiOperation({ summary: 'Gerar resumo executivo e analogia em ELI10, Prático ou Aprofundado' })
  generateSummary(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Param('moduleId') moduleId: string,
    @Body() dto: GenerateSummaryDto,
  ) {
    return this.tutor.generateModuleSummary(userId, id, moduleId, dto.depth);
  }

  @Patch('tracks/:id/prerequisites/:prerequisiteId')
  @ApiOperation({ summary: 'Atualizar status de um pré-requisito (dominado, aquecimento ou pulado)' })
  updatePrerequisite(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Param('prerequisiteId') prerequisiteId: string,
    @Body() dto: UpdatePrerequisiteDto,
  ) {
    return this.academy.updatePrerequisite(userId, id, prerequisiteId, dto);
  }

  @Get('tracks/:id/chat')
  @ApiOperation({ summary: 'Listar histórico do chat contínuo com o tutor da trilha' })
  listChat(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Query('moduleId') moduleId?: string,
  ) {
    return this.tutor.listMessages(userId, id, moduleId);
  }

  @Post('tracks/:id/chat')
  @ApiOperation({ summary: 'Enviar pergunta ao tutor integrado da trilha' })
  askTutor(@CurrentUser() userId: string, @Param('id') id: string, @Body() dto: AskTutorDto) {
    return this.tutor.askTutor(userId, id, dto);
  }

  @Delete('tracks/:id/chat')
  @ApiOperation({ summary: 'Limpar histórico da conversa com o tutor da trilha' })
  clearChat(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.tutor.clearMessages(userId, id);
  }
}
