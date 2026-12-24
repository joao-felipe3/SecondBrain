import { Body, Controller, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { EndWaitingDto, StartWaitingDto } from '../dto/task/task-waiting.dto';
import { TaskWaitingService } from '../services/workflow/task-waiting.service';

@ApiTags('tasks')
@Controller('task-waiting')
export class TaskWaitingController {
  constructor(private readonly waiting: TaskWaitingService) {}

  @Put(':id')
  @ApiOperation({ summary: 'Marcar que a tarefa depende de alguém ou de algo, com o dia de cobrar' })
  start(@Param('id') id: string, @Body() body: StartWaitingDto) {
    return this.waiting.start(id, body);
  }

  @Post(':id/end')
  @HttpCode(200)
  @ApiOperation({ summary: 'O que a tarefa esperava chegou: ela volta ao jogo' })
  end(@Param('id') id: string, @Body() body: EndWaitingDto) {
    return this.waiting.end(id, body);
  }
}
