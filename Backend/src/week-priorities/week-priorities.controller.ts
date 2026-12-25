import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { ChooseWeekPrioritiesDto, WeekPriorityDoneDto } from './week-priorities.dto';
import { WeekPrioritiesService } from './week-priorities.service';

@ApiTags('week-priorities')
@Controller('week-priorities')
export class WeekPrioritiesController {
  constructor(private readonly priorities: WeekPrioritiesService) {}

  @Get()
  @ApiOperation({ summary: 'As prioridades escolhidas na última Revisão da semana' })
  view(@CurrentUser() userId: string) {
    return this.priorities.view(userId);
  }

  @Put()
  @ApiOperation({ summary: 'Escolher até três prioridades: a lista nova toma o lugar da anterior' })
  choose(@CurrentUser() userId: string, @Body() body: ChooseWeekPrioritiesDto) {
    return this.priorities.choose(userId, body);
  }

  @Put(':id/done')
  @ApiOperation({ summary: 'Marcar ou desmarcar uma prioridade que não é tarefa' })
  setDone(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Body() { done }: WeekPriorityDoneDto,
  ) {
    return this.priorities.setDone(userId, id, done);
  }
}
