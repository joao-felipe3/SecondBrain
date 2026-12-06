import { Controller, Get, Param, Query } from '@nestjs/common';
import { GanttService, PertDiagramService } from '../services/visualization';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ViewCache } from '../../shared/cache/view-cache.service';
import { viewTag } from '../../shared/live/views';

@ApiTags('projects')
@Controller('projects')
export class ProjectsVisualizationController {
  constructor(
    private readonly ganttService: GanttService,
    private readonly pertDiagramService: PertDiagramService,
    private readonly views: ViewCache,
  ) {}

  @Get(':id/gantt-data')
  @ApiOperation({ summary: 'Get timeline data for Gantt chart visualization' })
  @ApiResponse({
    status: 200,
    description: 'Gantt data retrieved successfully.',
  })
  async getGanttData(@Param('id') id: string, @Query('includeCompleted') includeCompleted?: string) {
    const include =
      includeCompleted === undefined
        ? true
        : !['false', '0', 'no'].includes(String(includeCompleted).toLowerCase());

    // leitura guardada até a próxima gravação de tarefa, dependência, onda ou projeto (Onda C)
    return this.views.getOrCompute(`gantt:${id}:${include}`, [viewTag('gantt')], () =>
      this.ganttService.getGanttData(id, { includeCompleted: include }),
    );
  }

  @Get(':id/pert-diagram-data')
  @ApiOperation({
    summary: 'Get PERT/CPM network data for diagram visualization',
  })
  @ApiResponse({
    status: 200,
    description: 'PERT diagram data retrieved successfully.',
  })
  async getPertDiagramData(
    @Param('id') id: string,
    @Query('includeCompleted') includeCompleted?: string,
  ) {
    const include =
      includeCompleted === undefined
        ? true
        : !['false', '0', 'no'].includes(String(includeCompleted).toLowerCase());

    return this.views.getOrCompute(`pert:${id}:${include}`, [viewTag('pert')], () =>
      this.pertDiagramService.getPertDiagramData(id, { includeCompleted: include }),
    );
  }
}
