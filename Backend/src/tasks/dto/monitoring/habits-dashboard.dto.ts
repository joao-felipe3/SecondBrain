import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class DueTodayHabitDto {
  @ApiProperty({ example: '66b1f2c4d8f3a2e9c4f1a111' })
  id!: string;

  @ApiProperty({ example: 'Ler 20 páginas' })
  name!: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '2026-05-30T00:00:00.000Z',
  })
  deadline!: Date | null;
}

export class HabitDayDto {
  @ApiProperty({ example: '2026-05-29' })
  day!: string;

  @ApiProperty({ enum: ['done', 'skipped', 'missed', 'pending'], example: 'done' })
  status!: 'done' | 'skipped' | 'missed' | 'pending';
}

export class HabitSummaryDto {
  @ApiProperty({ type: [HabitDayDto], description: 'Últimas 4 semanas, só os dias em que houve algo' })
  days!: HabitDayDto[];

  @ApiProperty({ description: 'Id da série', example: '66b1f2c4d8f3a2e9c4f1a111' })
  id!: string;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'A ocorrência aberta' })
  taskId!: string | null;

  @ApiProperty({ example: 'Treinar' })
  name!: string;

  @ApiProperty({ example: 'todo' })
  status!: string;

  @ApiProperty({ enum: ['active', 'paused', 'ended'], example: 'active' })
  state!: 'active' | 'paused' | 'ended';

  @ApiProperty({ example: 5 })
  currentStreak!: number;

  @ApiProperty({ example: 12 })
  longestStreak!: number;

  @ApiProperty({ example: 80 })
  aderencePercent!: number;

  @ApiProperty({ example: 10 })
  completedCount!: number;

  @ApiProperty({ example: 1 })
  skippedCount!: number;

  @ApiProperty({ example: 2 })
  missedCount!: number;

  @ApiPropertyOptional({
    description: 'Meta semanal: feitas e meta da semana de hoje. A sequência e as falhas contam semanas',
    example: { done: 1, goal: 3 },
  })
  week?: { done: number; goal: number };

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '2026-05-29T00:00:00.000Z',
  })
  lastCompletedDate!: Date | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '2026-05-30T00:00:00.000Z',
  })
  deadline!: Date | null;
}

export class GetHabitsDashboardResponseDto {
  @ApiPropertyOptional({ example: '66b1f2c4d8f3a2e9c4f1a111' })
  projectId?: string;

  @ApiProperty({ example: 8 })
  totalHabits!: number;

  @ApiProperty({ example: 6 })
  activeHabits!: number;

  @ApiProperty({ example: 72 })
  averageAderencePercent!: number;

  @ApiProperty({ example: 3 })
  streaksOver7Days!: number;

  @ApiProperty({ example: 2 })
  dueTodayCount!: number;

  @ApiProperty({ type: [DueTodayHabitDto] })
  dueTodayHabits!: DueTodayHabitDto[];

  @ApiProperty({ type: [HabitSummaryDto] })
  habits!: HabitSummaryDto[];
}
