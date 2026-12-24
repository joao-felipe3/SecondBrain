import { Body, Controller, Get, NotFoundException, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../shared/user/current-user.decorator';
import { ProjectChatDto } from '../dto/project-chat.dto';
import { ProjectsService } from '../projects.service';
import { ProjectChatService } from './project-chat.service';

@ApiTags('project-chat')
@Controller('projects/:id/chat')
export class ProjectChatController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly chat: ProjectChatService,
  ) {}

  private async assertProject(id: string) {
    const project = await this.projects.findOne(id);
    if (!project) throw new NotFoundException('Project not found');
  }

  @Get()
  @ApiOperation({ summary: 'A conversa sobre o projeto e quantas mensagens restam hoje (sem IA)' })
  async history(@CurrentUser() userId: string, @Param('id') id: string) {
    await this.assertProject(id);
    return this.chat.history(userId, id);
  }

  @Post()
  @ApiOperation({
    summary: 'Mensagem sobre o projeto (uma chamada de IA; 30 por dia, 5 com busca na web)',
  })
  async send(@CurrentUser() userId: string, @Param('id') id: string, @Body() dto: ProjectChatDto) {
    await this.assertProject(id);
    return this.chat.send(userId, id, dto.question, dto.web === true);
  }
}
