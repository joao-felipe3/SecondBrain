import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { FOOD_SOURCES, MEAL_TYPES, type FoodSource, type MealType } from './nutrition.types';

export class MacroTotalsDto {
  @IsNumber()
  @Min(0)
  @Max(10000)
  kcal: number;

  @IsNumber()
  @Min(0)
  @Max(1000)
  proteinG: number;

  @IsNumber()
  @Min(0)
  @Max(1500)
  carbsG: number;

  @IsNumber()
  @Min(0)
  @Max(1000)
  fatG: number;

  @IsNumber()
  @Min(0)
  @Max(300)
  fiberG: number;
}

export class MicronutrientTotalsDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(500)
  ironMg?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10000)
  calciumMg?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(20000)
  potassiumMg?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5000)
  vitaminCMg?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(500)
  vitaminDMcg?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(500)
  vitaminB12Mcg?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5000)
  magnesiumMg?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(20000)
  sodiumMg?: number;
}

export class HouseholdMeasureDto {
  @IsString()
  @MaxLength(60)
  label: string;

  @IsNumber()
  @Min(1)
  @Max(2000)
  grams: number;
}

export class SaveCustomFoodDto {
  @IsString()
  @MaxLength(140)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  barcode?: string | null;

  @IsOptional()
  @IsIn(FOOD_SOURCES)
  source?: FoodSource;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  sourceAttribution?: string;

  @IsOptional()
  @IsBoolean()
  reliableMicronutrients?: boolean;

  @ValidateNested()
  @Type(() => MacroTotalsDto)
  per100g: MacroTotalsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => MicronutrientTotalsDto)
  microsPer100g?: MicronutrientTotalsDto;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => HouseholdMeasureDto)
  householdMeasures?: HouseholdMeasureDto[];
}

export class LoggedFoodItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  foodId?: string | null;

  @IsString()
  @MaxLength(140)
  name: string;

  @IsOptional()
  @IsNumber()
  @Min(0.1)
  @Max(100)
  quantity?: number;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  unitLabel?: string;

  @IsNumber()
  @Min(1)
  @Max(5000)
  grams: number;

  @IsOptional()
  @IsIn(FOOD_SOURCES)
  source?: FoodSource;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  sourceAttribution?: string;

  @IsOptional()
  @IsBoolean()
  reliableMicronutrients?: boolean;

  @ValidateNested()
  @Type(() => MacroTotalsDto)
  macros: MacroTotalsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => MicronutrientTotalsDto)
  micros?: MicronutrientTotalsDto;
}

export class CreateMealLogDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  slotId?: string | null;

  @IsOptional()
  @IsIn(MEAL_TYPES)
  mealType?: MealType;

  @IsString()
  @MaxLength(140)
  title: string;

  @IsOptional()
  @IsBoolean()
  fromPlannedSlot?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0.25)
  @Max(5)
  portionMultiplier?: number;

  @IsArray()
  @ArrayMaxSize(25)
  @ValidateNested({ each: true })
  @Type(() => LoggedFoodItemDto)
  items: LoggedFoodItemDto[];

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class LogFromSlotDto {
  @IsString()
  @MaxLength(64)
  slotId: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;

  @IsOptional()
  @IsNumber()
  @Min(0.25)
  @Max(5)
  portionMultiplier?: number;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  overrideTitle?: string;
}

export class UpdateMealLogPortionDto {
  @IsOptional()
  @IsNumber()
  @Min(0.25)
  @Max(5)
  portionMultiplier?: number;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class ParseFreeTextMealDto {
  @IsString()
  @MaxLength(400)
  text: string;
}
