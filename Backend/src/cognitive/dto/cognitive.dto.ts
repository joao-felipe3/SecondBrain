import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { BRAIN_DUMP_MAX } from '../schemas/brain-dump-item.schema';

export class CreateBrainDumpDto {
  @IsString()
  @MaxLength(BRAIN_DUMP_MAX)
  text!: string;

  @IsOptional()
  @IsIn(['manual', 'focus-intrusion'])
  source?: 'manual' | 'focus-intrusion';

  /** Id criado no aparelho: o mesmo pensamento reenviado não entra duas vezes. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  clientId?: string;

  /** Quando foi anotado, se o celular estava sem internet na hora. */
  @IsOptional()
  @IsISO8601()
  capturedAt?: string;
}

export class ConvertBrainDumpDto {
  @IsIn(['task', 'note', 'parking-lot'])
  target!: 'task' | 'note' | 'parking-lot';

  @IsOptional()
  @IsString()
  projectId?: string;

  /** Prazo da tarefa: ausente, amanhã; `null`, sem prazo. */
  @IsOptional()
  @IsDateString()
  deadline?: string | null;
}

export class GenerateWoopDto {
  @IsOptional()
  @IsString()
  projectId?: string;

  @IsOptional()
  @IsString()
  taskId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  targetName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  targetDescription?: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  existingWish?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  existingObstacle?: string;

  @IsOptional()
  @IsNumber()
  tzOffsetMinutes?: number;
}

export class SaveWoopDto {
  @IsOptional()
  @IsString()
  projectId?: string;

  @IsOptional()
  @IsString()
  taskId?: string;

  @IsString()
  @MaxLength(240)
  wish!: string;

  @IsString()
  @MaxLength(300)
  outcome!: string;

  @IsString()
  @MaxLength(300)
  obstacle!: string;

  @IsString()
  @MaxLength(200)
  planIf!: string;

  @IsString()
  @MaxLength(220)
  planThen!: string;
}

export class ApplyFreshStartDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  archiveTaskIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  focusTaskIds?: string[];

  @IsOptional()
  @IsBoolean()
  enableGentleLoop?: boolean;

  @IsOptional()
  @IsIn(['monday', 'month-start', 'post-holiday', 'comeback', 'manual'])
  milestoneType?: 'monday' | 'month-start' | 'post-holiday' | 'comeback' | 'manual';

  @IsOptional()
  @IsNumber()
  tzOffsetMinutes?: number;
}

export class DismissFreshStartDto {
  @IsOptional()
  @IsNumber()
  tzOffsetMinutes?: number;

  @IsOptional()
  @IsString()
  milestoneType?: string;
}
