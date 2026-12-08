import { Controller, NotFoundException, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProjectsService } from '../projects.service';
import { AgentQuestionsService } from './agent-questions.service';

@ApiTags('agent')
@Controller('projects/:id/agent/questions')
export class AgentQuestionsController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly questions: AgentQuestionsService,
  ) {}

  @Post()
  @ApiOperation({
    summary: 'O que falta saber antes de iniciar o agente (uma chamada de IA; não grava nada)',
  })
  async ask(@Param('id') id: string) {
    const project = await this.projects.findOne(id);
    if (!project) throw new NotFoundException('Project not found');
    return this.questions.questions(id);
  }
}
