import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { EvolutionPeriodDto } from './dto/evolution.dto';
import { EvolutionFocusService } from './services/evolution-focus.service';
import { EvolutionProjectsService } from './services/evolution-projects.service';
import { EvolutionTasksService } from './services/evolution-tasks.service';
import { EvolutionTimeService } from './services/evolution-time.service';

/** Tela Evolução (Fase 17, item 3). Só leitura. Quem pede vem da sessão: nenhuma rota recebe `:userId` (ADR-025). */
@ApiTags('evolution')
@Controller('evolution')
export class EvolutionController {
  constructor(
    private readonly time: EvolutionTimeService,
    private readonly focus: EvolutionFocusService,
    private readonly tasks: EvolutionTasksService,
    private readonly projects: EvolutionProjectsService,
  ) {}

  @Get('time')
  @ApiOperation({ summary: 'Tempo por semana inteira, por projeto e por tipo, com o período anterior' })
  timeView(@CurrentUser() userId: string, @Query() query: EvolutionPeriodDto) {
    return this.time.view(userId, query.weeks);
  }

  @Get('focus')
  @ApiOperation({
    summary: 'O que atrapalha o foco, em que horários, por quanto tempo e com que energia',
  })
  focusView(@CurrentUser() userId: string, @Query() query: EvolutionPeriodDto) {
    return this.focus.view(userId, query.weeks);
  }

  @Get('tasks')
  @ApiOperation({ summary: 'Previsão contra tempo registrado, onde travou e o que funcionou' })
  tasksView(@CurrentUser() userId: string, @Query() query: EvolutionPeriodDto) {
    return this.tasks.view(userId, query.weeks);
  }

  @Get('projects')
  @ApiOperation({ summary: 'Quanto cada projeto aberto andou e onde o plano esperava estar hoje' })
  projectsView() {
    return this.projects.view();
  }
}
