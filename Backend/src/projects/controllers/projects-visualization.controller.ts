import { Controller, Get, Param, Query } from '@nestjs/common';
import { GanttService, PertDiagramService } from '../services/visualization';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';

@ApiTags('projects')
@Controller('projects')
export class ProjectsVisualizationController {
  constructor(
    private readonly ganttService: GanttService,
    private readonly pertDiagramService: PertDiagramService,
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

    return this.ganttService.getGanttData(id, {
      includeCompleted: include,
    });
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

    return this.pertDiagramService.getPertDiagramData(id, {
      includeCompleted: include,
    });
  }
}
