import { Types } from 'mongoose';
import {
  IsString,
  IsOptional,
  IsNumber,
  IsBoolean,
  IsDate,
  IsArray,
  IsIn,
  IsInt,
  IsMongoId,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { REPEAT_MODES, type TaskRepeat } from '../../domain/task.types';
import { WORK_TYPES, type WorkType } from '../../../shared/domain/work-type';

export class ChecklistItemDto {
  @ApiProperty({ description: 'Item text' })
  @IsString()
  item!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  completed?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  order?: number;

  @ApiPropertyOptional({ description: 'When the item was checked' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  completedAt?: Date;
}

export class RecurringExceptionDto {
  @Type(() => Date)
  @IsDate()
  date!: Date;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class RecurringRuleDto {
  @IsString()
  frequency!: string;

  @IsNumber()
  interval!: number;

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  daysOfWeek?: number[];

  /** Mensal: o dia em que a série cai (1 a 31). Preenchido pelo servidor a partir da primeira data. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  dayOfMonth?: number;

  /** `weekly-goal`: quantas vezes por semana (1 a 7), em qualquer dia. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  timesPerWeek?: number;

  /** `weekly-goal`: desde quando a meta vale. Preenchido pelo servidor. */
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  goalSince?: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  endDate?: Date;

  @IsOptional()
  @IsArray()
  exceptions?: Array<Date | RecurringExceptionDto>;
}

/** Lembrete próprio do hábito. Sem ele, valem as configurações gerais de aviso de prazo. */
export class HabitReminderDto {
  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;

  @ApiPropertyOptional({ description: 'Hora do aviso (0 a 23)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(23)
  hour?: number;

  @ApiPropertyOptional({ description: 'Minuto do aviso (0 a 59)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(59)
  minute?: number;
}

/** Repetição comum: todo ano, ou alguns dias depois de concluir. Não é hábito. */
export class TaskRepeatDto {
  @ApiProperty({ enum: REPEAT_MODES })
  @IsIn([...REPEAT_MODES])
  mode!: TaskRepeat['mode'];

  @ApiPropertyOptional({ description: 'Em quantos dias a tarefa volta (só em `after-done`)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  days?: number;
}

export class CreateTaskDto {
  @ApiProperty({ description: 'Task title / name' })
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  definitionOfDone?: string;

  @ApiPropertyOptional({ description: 'Critério observável de concluído (Fase 12, até 200 chars)' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  successCriteria?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  checklist?: Array<string | ChecklistItemDto>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  pomodorosPlanned?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  pomodorosDid?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  pertOptimisticMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  pertMostLikelyMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  pertPessimisticMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  pertExpectedMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  pertVariance?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  requirementIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  journeyItemIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  rtmRisk?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  rtmRiskReason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  evmProgress?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  evmPlannedValueMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  evmEarnedValueMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  evmSchedulePerformanceIndex?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  evmAlert?: string;

  @ApiPropertyOptional({ type: Date, nullable: true, description: 'Prazo; null deixa sem prazo' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  deadline?: Date | null;

  @ApiPropertyOptional({
    type: TaskRepeatDto,
    nullable: true,
    description: 'Repetição comum; null deixa de repetir',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => TaskRepeatDto)
  repeat?: TaskRepeat | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  priority?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  difficult?: number;

  @ApiPropertyOptional({
    enum: ['quest', 'upkeep'],
    description: 'Quest (progresso) ou Upkeep (manutenção)',
  })
  @IsOptional()
  @IsIn(['quest', 'upkeep'])
  kind?: 'quest' | 'upkeep';

  @ApiPropertyOptional({
    enum: ['sleep', 'food', 'order'],
    description: 'Pilar da Durabilidade que o Upkeep restaura (só vale em Upkeep)',
  })
  @IsOptional()
  @IsIn(['sleep', 'food', 'order'])
  pillar?: 'sleep' | 'food' | 'order';

  @ApiPropertyOptional({
    enum: WORK_TYPES,
    nullable: true,
    description: 'Tipo de trabalho desta tarefa; null volta a valer o do projeto',
  })
  @IsOptional()
  @IsIn([...WORK_TYPES])
  workType?: WorkType;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Área da vida só deste hábito; null volta a valer a do projeto',
  })
  @IsOptional()
  @IsMongoId()
  areaId?: string;

  @ApiPropertyOptional({ description: 'Kit opcional de equipamento da Quest profunda' })
  @IsOptional()
  @IsArray()
  kit?: Array<{ label: string; ready?: boolean }>;

  @ApiPropertyOptional()
  @IsOptional()
  project?: string | Types.ObjectId;

  @ApiPropertyOptional()
  @IsOptional()
  parentTaskId?: string | Types.ObjectId;

  @ApiPropertyOptional()
  @IsOptional()
  parentWbsNodeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  wbsPath?: string;

  @ApiPropertyOptional({ description: 'Onda (Rolling Wave) que originou a tarefa' })
  @IsOptional()
  @IsString()
  waveId?: string;

  @ApiPropertyOptional({ description: 'Fatia do pacote WBS dentro da onda' })
  @IsOptional()
  @IsString()
  waveSliceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  generationBatchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  milestoneId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  experience?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isConcluded?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  late?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  prize?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  recurrency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  notification?: Date;

  @ApiPropertyOptional({ description: 'Data e hora do lembrete; `null` tira o que havia' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  remindAt?: Date | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  microTaskType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  parentRecurringId?: string | Types.ObjectId;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isRecurringInstance?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['pending', 'completed', 'skipped'])
  recurringState?: 'pending' | 'completed' | 'skipped';

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RecurringRuleDto)
  recurringRule?: RecurringRuleDto;

  @ApiPropertyOptional({ type: HabitReminderDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => HabitReminderDto)
  habitReminder?: HabitReminderDto | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cognitiveMode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contextTag?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  themeTag?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['todo', 'doing', 'review', 'done'])
  status?: 'todo' | 'doing' | 'review' | 'done';
}

export class RecurringTaskOccurrenceDto extends CreateTaskDto {
  @ApiProperty()
  @IsNumber()
  kanbanOrder!: number;

  @ApiProperty()
  @Type(() => Date)
  @IsDate()
  statusUpdatedAt!: Date;

  /** A data que a regra deu a esta ocorrência; o prazo pode mudar (adiar) sem deslocar a série. */
  recurringDate?: Date;
  /** Datas da regra que passaram em branco antes desta ocorrência. */
  recurringMissedBefore?: number;
  /** Meta semanal: quantas vezes faltam na semana, contando esta. */
  goalLeft?: number;
}
