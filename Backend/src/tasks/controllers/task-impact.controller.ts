import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { TaskImpactService } from '../services/dependencies';

@ApiTags('tasks')
@Controller('tasks')
export class TaskImpactController {
  constructor(private readonly impact: TaskImpactService) {}

  @Get(':id/impact')
  @ApiOperation({ summary: 'Tarefas afetadas se esta for excluída ou adiada' })
  @ApiResponse({ status: 200, description: 'Dependentes e subtarefas em aberto.' })
  @ApiResponse({ status: 404, description: 'Tarefa não encontrada.' })
  async getImpact(@Param('id') id: string) {
    return this.impact.describe(id);
  }
}
