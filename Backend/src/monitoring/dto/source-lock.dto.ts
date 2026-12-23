import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { LOCK_TUNING } from '../../gamification/rules/source-lock.util';

export class UpdateSourceLockDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  /** Ligar ou renovar pede confirmação explícita. */
  @IsOptional()
  @IsBoolean()
  confirmed?: boolean;

  @IsOptional()
  @IsBoolean()
  includeOffDays?: boolean;

  @IsOptional()
  @IsInt()
  @Min(LOCK_TUNING.passMinutesMin)
  @Max(LOCK_TUNING.dailyLimitMax)
  dailyLimitMinutes?: number;
}

export class ReleaseLockDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;

  /** Quando foi apertada: sem rede, a emergência vale na hora e o aviso chega depois. */
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  occurredAt?: Date;
}

export class FreePassDto {
  @IsMongoId()
  rewardId!: string;
}
