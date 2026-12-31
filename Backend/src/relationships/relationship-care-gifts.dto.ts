import {
  ArrayMaxSize,
  IsArray,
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
  MinLength,
} from 'class-validator';
import {
  CARE_ITEM_KINDS,
  CARE_ITEM_STATUSES,
  type CareItemKind,
  type CareItemStatus,
} from './schemas/relationship-care-item.schema';
import {
  GIFT_KINDS,
  GIFT_ORIGINS,
  GIFT_STATUSES,
  type GiftKind,
  type GiftOrigin,
  type GiftStatus,
} from './schemas/relationship-gift.schema';

export const HELP_OUTCOMES = ['yes', 'partial', 'no'] as const;
export type HelpOutcome = (typeof HELP_OUTCOMES)[number];

export class CreateCareItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  personId: string;

  @IsIn(CARE_ITEM_KINDS)
  kind: CareItemKind;

  @IsString()
  @MinLength(1)
  @MaxLength(260)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  heavyPeriodLabel?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  scheduledDate?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1439)
  startMinute?: number;

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(360)
  durationMinutes?: number;

  @IsOptional()
  @IsBoolean()
  reserveInRoutine?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  reusedFromId?: string | null;
}

export class UpdateCareItemDto {
  @IsOptional()
  @IsIn(CARE_ITEM_STATUSES)
  status?: CareItemStatus;

  @IsOptional()
  @IsIn(HELP_OUTCOMES)
  helped?: HelpOutcome | null;

  @IsOptional()
  @IsBoolean()
  thanked?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reflectionNote?: string;

  @IsOptional()
  @IsBoolean()
  reserveInRoutine?: boolean;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  scheduledDate?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1439)
  startMinute?: number;

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(360)
  durationMinutes?: number;
}

export class CreateImportantDateDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  personId: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  title: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{2}-\d{2}$/)
  monthDay?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  exactDate?: string | null;

  @IsOptional()
  @IsBoolean()
  recurringYearly?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @IsInt({ each: true })
  leadDays?: number[];

  @IsOptional()
  @IsString()
  @MaxLength(400)
  notes?: string;
}

export class UpdateImportantDateDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{2}-\d{2}$/)
  monthDay?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  exactDate?: string | null;

  @IsOptional()
  @IsBoolean()
  recurringYearly?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @IsInt({ each: true })
  leadDays?: number[];

  @IsOptional()
  @IsString()
  @MaxLength(400)
  notes?: string;
}

export class CreateGiftDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  personId: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title: string;

  @IsOptional()
  @IsIn(GIFT_KINDS)
  kind?: GiftKind;

  @IsOptional()
  @IsIn(GIFT_ORIGINS)
  origin?: GiftOrigin;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  linkedNoteId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  linkedNotePreview?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100000)
  priceBrl?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100000)
  budgetBrl?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  url?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(90)
  deliveryLeadDays?: number;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  targetDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  occasionTitle?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  experienceDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  reservationInfo?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  validUntil?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  notes?: string;
}

export class UpdateGiftDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title?: string;

  @IsOptional()
  @IsIn(GIFT_KINDS)
  kind?: GiftKind;

  @IsOptional()
  @IsIn(GIFT_ORIGINS)
  origin?: GiftOrigin;

  @IsOptional()
  @IsIn(GIFT_STATUSES)
  status?: GiftStatus;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100000)
  priceBrl?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100000)
  budgetBrl?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  url?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(90)
  deliveryLeadDays?: number;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  targetDate?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  buyByDate?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  wrapByDate?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  deliverByDate?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  experienceDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  reservationInfo?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  validUntil?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  givenAt?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  reactionNote?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  notes?: string;
}
