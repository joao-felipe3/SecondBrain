import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { TaskArchiveService } from '../services/workflow/task-archive.service';

@ApiTags('tasks')
@Controller('task-archive')
export class TaskArchiveController {
  constructor(private readonly archive: TaskArchiveService) {}

  @Get()
  @ApiOperation({ summary: 'As tarefas apagadas nos últimos 30 dias' })
  list() {
    return this.archive.list();
  }

  @Post(':id/restore')
  @HttpCode(200)
  @ApiOperation({ summary: 'Trazer de volta uma tarefa guardada ou apagada' })
  restore(@Param('id') id: string) {
    return this.archive.restore(id);
  }
}
