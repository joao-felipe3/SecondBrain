import { IsString, IsObject, IsOptional, IsNumber, IsDate, IsIn, IsMongoId } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { WORK_TYPES, type WorkType } from '../../shared/domain/work-type';
import { SmartObjectiveDto } from './smart-objective.dto';

export class CreateProjectDto {
  @ApiProperty({ description: 'Project name' })
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  color?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  startDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  deadline?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  totalHoursWorked?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  plannedHours?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  shortTermGoal?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  midTermGoal?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  longTermGoal?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  progressPercentage?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  experience?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  reward?: number;

  @ApiPropertyOptional({ description: 'Optional GitHub repository slug (owner/repo)' })
  @IsOptional()
  @IsString()
  githubRepo?: string;

  @ApiPropertyOptional({ enum: ['journey', 'training-arc'] })
  @IsOptional()
  @IsIn(['journey', 'training-arc'])
  narrativeMode?: 'journey' | 'training-arc';

  @ApiPropertyOptional({
    enum: WORK_TYPES,
    nullable: true,
    description: 'Tipo de trabalho que as tarefas do projeto herdam',
  })
  @IsOptional()
  @IsIn([...WORK_TYPES])
  workType?: WorkType;

  /** O livro do projeto grava o objetivo junto, ao criar e ao editar. */
  @IsOptional()
  @IsObject()
  smartObjective?: SmartObjectiveDto;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'Área da vida; null tira' })
  @IsOptional()
  @IsMongoId()
  areaId?: string;
}
