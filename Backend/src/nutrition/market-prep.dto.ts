import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { GROCERY_AISLES, type GroceryAisle } from './nutrition.types';
import { KITCHEN_REMINDER_STATUSES, type KitchenReminderStatus } from './schemas/batch-prep-plan.schema';
import {
  PANTRY_LOCATIONS,
  PANTRY_STATUSES,
  type PantryLocation,
  type PantryStatus,
} from './schemas/pantry-item.schema';

export class CreatePantryItemDto {
  @IsString()
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100000)
  quantity?: number;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  unit?: string;

  @IsOptional()
  @IsIn(GROCERY_AISLES)
  aisle?: GroceryAisle;

  @IsOptional()
  @IsIn(PANTRY_STATUSES)
  status?: PantryStatus;

  @IsOptional()
  @IsIn(PANTRY_LOCATIONS)
  storageLocation?: PantryLocation;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  expiresOn?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  notes?: string;
}

export class UpdatePantryItemDto extends CreatePantryItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  declare name: string;
}

export class GenerateShoppingListDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;
}

export class AddShoppingItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;

  @IsString()
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsNumber()
  @Min(0.01)
  @Max(100000)
  quantity?: number;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  unit?: string;

  @IsOptional()
  @IsIn(GROCERY_AISLES)
  aisle?: GroceryAisle;
}

export class UpdateShoppingItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;

  @IsOptional()
  @IsBoolean()
  checked?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0.01)
  @Max(100000)
  quantity?: number;

  @IsOptional()
  @IsBoolean()
  sendToPantry?: boolean;
}

export class GenerateBatchPrepDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  prepDate?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1439)
  startMinute?: number;

  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(360)
  durationMinutes?: number;
}

export class ReservePrepBlockDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  prepDate?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1439)
  startMinute?: number;

  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(360)
  durationMinutes?: number;
}

export class UpdatePrepStepDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;

  @IsBoolean()
  done: boolean;
}

export class UpdateKitchenReminderDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;

  @IsIn(KITCHEN_REMINDER_STATUSES)
  status: KitchenReminderStatus;
}

export class AddKitchenReminderDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;

  @IsString()
  @MaxLength(120)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(260)
  detail?: string;

  @IsString()
  @MaxLength(10)
  remindDate: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1439)
  remindMinute?: number;
}
