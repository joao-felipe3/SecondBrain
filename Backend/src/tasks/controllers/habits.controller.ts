import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { GetHabitsDashboardDto } from '../dto/monitoring/get-habits-dashboard.dto';
import { GetHabitsDashboardResponseDto } from '../dto/monitoring/habits-dashboard.dto';
import { TasksHabitsService } from '../services/monitoring';

@ApiTags('habits')
@Controller('habits')
export class HabitsController {
  constructor(private readonly habits: TasksHabitsService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Retorna dashboard de hábitos e streaks' })
  @ApiResponse({
    status: 200,
    description: 'Dashboard retornado com sucesso.',
    type: GetHabitsDashboardResponseDto,
  })
  async getHabitsDashboard(
    @Query() query: GetHabitsDashboardDto,
  ): Promise<GetHabitsDashboardResponseDto> {
    return this.habits.getHabitsDashboard(query);
  }
}
