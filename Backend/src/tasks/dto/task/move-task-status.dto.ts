import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsNumber, IsOptional, Min } from 'class-validator';

export class MoveTaskStatusDto {
  @ApiProperty({ enum: ['todo', 'doing', 'review', 'done'] })
  @IsIn(['todo', 'doing', 'review', 'done'])
  status!: 'todo' | 'doing' | 'review' | 'done';

  /** Optional absolute kanbanOrder to set on the destination column */
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  toOrder?: number;

  /** Optional index position within destination column (0-based). When provided, service will compute an order between neighboring items. */
  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  toIndex?: number;

  /** Optional source status (helpful for optimistic UI) */
  @ApiPropertyOptional({ enum: ['todo', 'doing', 'review', 'done'] })
  @IsOptional()
  @IsIn(['todo', 'doing', 'review', 'done'])
  fromStatus?: 'todo' | 'doing' | 'review' | 'done';

  /** Optional source order value (optimistic) */
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  fromOrder?: number;
}
