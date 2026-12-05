import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { CYCLE_TEXT_MAX } from '../schemas/game-cycle.schema';
import { LOOT_LIMITS } from '../schemas/game-loot.schema';

export class CloseCycleDto {
  @IsOptional()
  @IsString()
  @MaxLength(CYCLE_TEXT_MAX)
  decisions?: string;

  @IsOptional()
  @IsString()
  @MaxLength(CYCLE_TEXT_MAX)
  causes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(CYCLE_TEXT_MAX)
  learnings?: string;

  /** Manter o XP do projeto (padrão: sim). */
  @IsOptional()
  @IsBoolean()
  keepProgress?: boolean;
}

export class CreateLootDto {
  @IsString()
  @MinLength(1)
  @MaxLength(LOOT_LIMITS.titleMax)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(LOOT_LIMITS.noteMax)
  note?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LOOT_LIMITS.maxSteps)
  @IsString({ each: true })
  steps?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LOOT_LIMITS.maxTags)
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(64)
  sourceTaskId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  sourceTaskName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  projectId?: string;
}

export class LootQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  q?: string;

  @IsOptional()
  @IsString()
  @MaxLength(LOOT_LIMITS.tagMax)
  tag?: string;
}
