import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProjectsService } from '../projects.service';
import { ObserverService } from './observer.service';

@ApiTags('observer')
@Controller('projects/:id/observer')
export class ObserverController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly observer: ObserverService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Riscos, ritmo e ciclos de dependência de um projeto, com sugestões (sem IA, sem gravar)',
  })
  async report(@Param('id') id: string) {
    const project = await this.projects.findOne(id);
    if (!project) throw new NotFoundException('Project not found');
    return this.observer.report(id);
  }
}
