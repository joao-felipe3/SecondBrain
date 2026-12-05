import { IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { REWARD_LIMITS } from '../schemas/game-reward.schema';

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
}
