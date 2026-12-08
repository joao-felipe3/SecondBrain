import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProjectsService } from '../projects.service';
import { MethodResearchService } from '../services/review/method-research.service';

/** A aba "Fontes": o que a web já trouxe para o projeto. */
@ApiTags('project-sources')
@Controller('projects/:id/sources')
export class ProjectSourcesController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly research: MethodResearchService,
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
}
