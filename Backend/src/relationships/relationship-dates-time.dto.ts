import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type {
  DateCostLevel,
  DateEnergyRequired,
  DateWeatherFit,
} from './schemas/relationship-date-idea.schema';
import type { ProtectedBlockStatus } from './schemas/relationship-protected-block.schema';

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class CreateDateIdeaDto {
  @ApiProperty()
  @IsString()
  personId!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({ enum: ['free', 'low', 'medium', 'high'] })
  @IsOptional()
  @IsIn(['free', 'low', 'medium', 'high'])
  costLevel?: DateCostLevel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  estimatedCostBrl?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(720)
  durationMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(240)
  travelMinutes?: number;

  @ApiPropertyOptional({ enum: ['indoor', 'outdoor', 'any'] })
  @IsOptional()
  @IsIn(['indoor', 'outdoor', 'any'])
  weather?: DateWeatherFit;

  @ApiPropertyOptional({ enum: ['low', 'medium', 'high'] })
  @IsOptional()
  @IsIn(['low', 'medium', 'high'])
  energyRequired?: DateEnergyRequired;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  needsReservation?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  reservationLeadDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(240)
  reservationInfo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  tried?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  wantToRepeat?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdateDateIdeaDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional({ enum: ['free', 'low', 'medium', 'high'] })
  @IsOptional()
  @IsIn(['free', 'low', 'medium', 'high'])
  costLevel?: DateCostLevel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  estimatedCostBrl?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(720)
  durationMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(240)
  travelMinutes?: number;

  @ApiPropertyOptional({ enum: ['indoor', 'outdoor', 'any'] })
  @IsOptional()
  @IsIn(['indoor', 'outdoor', 'any'])
  weather?: DateWeatherFit;

  @ApiPropertyOptional({ enum: ['low', 'medium', 'high'] })
  @IsOptional()
  @IsIn(['low', 'medium', 'high'])
  energyRequired?: DateEnergyRequired;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  needsReservation?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  reservationLeadDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(240)
  reservationInfo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  tried?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  wantToRepeat?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class CreateProtectedBlockDto {
  @ApiProperty()
  @IsString()
  personId!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(200)
  title!: string;

  @ApiProperty()
  @IsString()
  @Matches(DAY_PATTERN)
  date!: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(1439)
  startMinute!: number;

  @ApiProperty()
  @IsInt()
  @Min(15)
  @Max(720)
  durationMinutes!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(240)
  travelMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isRitual?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  recurrenceWeeklyDay?: number | null;

  @ApiPropertyOptional({
    description: 'Quantas semanas reservar agora para rituais recorrentes (1–26).',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(26)
  repeatWeeks?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  silenceGuardian?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  muteWorkNotices?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  needsReservation?: boolean;

  @ApiPropertyOptional({ description: 'Quantos dias antes lembrar de reservar o lugar.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  reservationLeadDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dateIdeaId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(-720)
  @Max(840)
  tzOffsetMinutes?: number;
}

export class UpdateProtectedBlockDto {
  @ApiPropertyOptional({ enum: ['scheduled', 'completed', 'cancelled'] })
  @IsOptional()
  @IsIn(['scheduled', 'completed', 'cancelled'])
  status?: ProtectedBlockStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  reservationDone?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  silenceGuardian?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  muteWorkNotices?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
