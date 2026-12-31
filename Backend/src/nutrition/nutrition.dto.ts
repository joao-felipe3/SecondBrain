import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  GROCERY_AISLES,
  HEALTH_GOALS,
  MEAL_CHOICES,
  MEAL_LOCATIONS,
  MEAL_SLOT_STATUSES,
  MEAL_TYPES,
  type GroceryAisle,
  type HealthGoal,
  type MealChoice,
  type MealLocation,
  type MealSlotStatus,
  type MealType,
} from './nutrition.types';

export class DefaultMealSlotDto {
  @IsString()
  @MaxLength(32)
  slotKey: string;

  @IsString()
  @MaxLength(60)
  label: string;

  @IsInt()
  @Min(0)
  @Max(1439)
  minuteOfDay: number;

  @IsIn(MEAL_LOCATIONS)
  defaultLocation: MealLocation;

  @IsBoolean()
  defaultCanReheat: boolean;

  @IsInt()
  @Min(5)
  @Max(180)
  defaultDurationMinutes: number;
}

export class HealthPrivacyDto {
  @IsOptional()
  @IsBoolean()
  allowHealthAi?: boolean;
}

export class NumericRangeDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10000)
  min?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10000)
  max?: number | null;
}

export class MacroTargetRangesDto {
  @ValidateNested()
  @Type(() => NumericRangeDto)
  kcal: NumericRangeDto;

  @ValidateNested()
  @Type(() => NumericRangeDto)
  proteinG: NumericRangeDto;

  @ValidateNested()
  @Type(() => NumericRangeDto)
  carbsG: NumericRangeDto;

  @ValidateNested()
  @Type(() => NumericRangeDto)
  fatG: NumericRangeDto;

  @ValidateNested()
  @Type(() => NumericRangeDto)
  fiberG: NumericRangeDto;
}

export class NutritionTargetSettingsDto {
  @IsString()
  @MaxLength(10)
  effectiveFrom: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  prescribedBy?: string;

  @ValidateNested()
  @Type(() => MacroTargetRangesDto)
  defaultRanges: MacroTargetRangesDto;

  @IsOptional()
  @IsBoolean()
  useTrainingDayTargets?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => MacroTargetRangesDto)
  trainingDayRanges?: MacroTargetRangesDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => MacroTargetRangesDto)
  restDayRanges?: MacroTargetRangesDto | null;
}

export class UpsertHealthProfileDto {
  @IsOptional()
  @IsIn(HEALTH_GOALS)
  goal?: HealthGoal;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  goalNote?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  allergies?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  restrictions?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  dislikes?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  equipment?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  trainingDays?: number[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => DefaultMealSlotDto)
  defaultMealSlots?: DefaultMealSlotDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => HealthPrivacyDto)
  privacy?: HealthPrivacyDto;

  @IsOptional()
  @IsBoolean()
  numberlessMode?: boolean;

  @IsOptional()
  @IsBoolean()
  measurementRemindersEnabled?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => NutritionTargetSettingsDto)
  nutritionTargets?: NutritionTargetSettingsDto | null;
}

export class RecipeIngredientDto {
  @IsString()
  @MaxLength(100)
  name: string;

  @IsNumber()
  @Min(0)
  @Max(100000)
  quantity: number;

  @IsString()
  @MaxLength(32)
  unit: string;

  @IsIn(GROCERY_AISLES)
  aisle: GroceryAisle;

  @IsOptional()
  @IsBoolean()
  optional?: boolean;
}

export class CreateRecipeDto {
  @IsString()
  @MaxLength(120)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  description?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsIn(MEAL_TYPES, { each: true })
  mealTypes?: MealType[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => RecipeIngredientDto)
  ingredients?: RecipeIngredientDto[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  servings?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(480)
  prepMinutes?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10000)
  estimatedCostBrl?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  shelfLifeDays?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  freezerDays?: number | null;

  @IsOptional()
  @IsBoolean()
  canFreeze?: boolean;

  @IsOptional()
  @IsBoolean()
  portable?: boolean;

  @IsOptional()
  @IsBoolean()
  needsReheat?: boolean;

  @IsOptional()
  @IsBoolean()
  isPlanB?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  instructions?: string;
}

export class UpdateRecipeDto extends CreateRecipeDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  declare title: string;

  @IsOptional()
  @IsBoolean()
  archived?: boolean;
}

export class UpdateMealSlotDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1439)
  plannedMinute?: number;

  @IsOptional()
  @IsIn(MEAL_LOCATIONS)
  location?: MealLocation;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(180)
  availableMinutes?: number;

  @IsOptional()
  @IsBoolean()
  canReheat?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  recipeId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  mealTitle?: string;

  @IsOptional()
  @IsNumber()
  @Min(0.25)
  @Max(20)
  servings?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  planBRecipeId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  planBTitle?: string;

  @IsOptional()
  @IsIn(MEAL_CHOICES)
  activeChoice?: MealChoice;

  @IsOptional()
  @IsIn(MEAL_SLOT_STATUSES)
  status?: MealSlotStatus;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class SyncWeekRoutineDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;
}

export class TogglePlanBDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;
}

export class RepeatWeekPlanDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  targetWeekStart?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  sourceWeekStart?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  templateId?: string;
}

export class SaveMealPlanTemplateDto {
  @IsString()
  @MaxLength(100)
  templateName: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
