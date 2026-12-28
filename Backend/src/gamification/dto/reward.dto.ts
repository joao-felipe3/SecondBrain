import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { LOCK_SOURCE_TYPES, LOCK_TUNING, type LockSource } from '../rules/source-lock.util';
import { REWARD_LIMITS } from '../schemas/game-reward.schema';

export class RewardSourceDto {
  @IsIn(LOCK_SOURCE_TYPES)
  matchType!: LockSource['matchType'];

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  pattern!: string;
}

export class CreateRewardDto {
  @IsString()
  @MinLength(1)
  @MaxLength(REWARD_LIMITS.nameMax)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(REWARD_LIMITS.descriptionMax)
  description?: string;

  @IsInt()
  @Min(REWARD_LIMITS.priceMin)
  @Max(REWARD_LIMITS.priceMax)
  price!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(REWARD_LIMITS.weeklyLimitMax)
  weeklyLimit?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  /** Sites, apps ou canais do YouTube que ela abre; vazio = recompensa fora da tela. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LOCK_TUNING.sourcesPerReward)
  @ValidateNested({ each: true })
  @Type(() => RewardSourceDto)
  sources?: RewardSourceDto[];

  /** Duração do passe; obrigatória quando há fontes. */
  @IsOptional()
  @IsInt()
  @Min(LOCK_TUNING.passMinutesMin)
  @Max(LOCK_TUNING.passMinutesMax)
  minutes?: number;
}

export class UpdateRewardDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(REWARD_LIMITS.nameMax)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(REWARD_LIMITS.descriptionMax)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(REWARD_LIMITS.priceMin)
  @Max(REWARD_LIMITS.priceMax)
  price?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(REWARD_LIMITS.weeklyLimitMax)
  weeklyLimit?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  /** Sites, apps ou canais do YouTube que ela abre; vazio = recompensa fora da tela. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LOCK_TUNING.sourcesPerReward)
  @ValidateNested({ each: true })
  @Type(() => RewardSourceDto)
  sources?: RewardSourceDto[];

  /** Duração do passe; obrigatória quando há fontes. */
  @IsOptional()
  @IsInt()
  @Min(LOCK_TUNING.passMinutesMin)
  @Max(LOCK_TUNING.passMinutesMax)
  minutes?: number;
}

export class RedeemRewardDto {
  /** Um por clique em "Resgatar": o mesmo pedido repetido não cobra de novo. */
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(64)
  requestId?: string;
}
