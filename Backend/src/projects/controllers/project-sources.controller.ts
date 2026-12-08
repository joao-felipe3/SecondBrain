import { Body, Controller, Get, NotFoundException, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AskMaterialsDto } from '../dto/project-sources.dto';
import { ProjectsService } from '../projects.service';
import { MaterialQuestionService } from '../services/materials/material-question.service';
import { MethodResearchService } from '../services/review/method-research.service';

/** A aba "Fontes": o que a web já trouxe para o projeto e as perguntas aos materiais enviados. */
@ApiTags('project-sources')
@Controller('projects/:id/sources')
export class ProjectSourcesController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly research: MethodResearchService,
    private readonly questions: MaterialQuestionService,
  ) {}

  private async assertProject(id: string) {
    const project = await this.projects.findOne(id);
    if (!project) throw new NotFoundException('Project not found');
  }

  @Get('web')
  @ApiOperation({ summary: 'Pesquisas na web já guardadas (30 dias), com as fontes; não gasta IA' })
  async web(@Param('id') id: string) {
    await this.assertProject(id);
    return this.research.saved(id);
  }

  @Get('questions')
  @ApiOperation({ summary: 'Últimas perguntas feitas aos materiais' })
  async history(@Param('id') id: string) {
    await this.assertProject(id);
    return this.questions.history(id);
  }

  @Post('questions')
  @ApiOperation({
    summary:
      'Perguntar aos materiais (uma chamada de IA; 20 por dia; responde só com os trechos achados)',
  })
  async ask(@Param('id') id: string, @Body() dto: AskMaterialsDto) {
    await this.assertProject(id);
    return this.questions.ask(id, dto.question);
  }
}
