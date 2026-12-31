import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  NOTE_CATEGORIES,
  NOTE_ORIGINS,
  PERSON_ROLES,
  THREAD_KINDS,
  THREAD_STATUSES,
  type NoteCategory,
  type NoteOrigin,
  type PersonRole,
  type ThreadKind,
  type ThreadStatus,
} from './relationships.types';

export class SetupVaultDto {
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  passphrase: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120)
  autoLockMinutes?: number;
}

export class UnlockVaultDto {
  @IsOptional()
  @IsString()
  @MaxLength(128)
  passphrase?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  recoveryCode?: string;

  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  newPassphrase?: string;
}

export class RegisterBiometricDto {
  @IsString()
  @MinLength(4)
  @MaxLength(256)
  credentialId: string;

  @IsString()
  @MinLength(32)
  @MaxLength(2048)
  publicKeySpki: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  label?: string;
}

export class UnlockBiometricDto {
  @IsString()
  @MinLength(4)
  @MaxLength(256)
  credentialId: string;

  @IsString()
  @MinLength(16)
  @MaxLength(256)
  challenge: string;

  @IsString()
  @MinLength(16)
  @MaxLength(4096)
  authenticatorData: string;

  @IsString()
  @MinLength(16)
  @MaxLength(4096)
  clientDataJSON: string;

  @IsString()
  @MinLength(16)
  @MaxLength(4096)
  signature: string;
}

export class UpdateVaultSettingsDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120)
  autoLockMinutes?: number;

  @IsOptional()
  @IsBoolean()
  paused?: boolean;

  @IsOptional()
  @IsBoolean()
  discreteNotifications?: boolean;

  @IsOptional()
  @IsBoolean()
  offDateTreatsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  researchAiEnabled?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  newPassphrase?: string;
}

export class PartnerEssentialsDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  sizes?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  allergies?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  favorites?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(400)
  supportStyle?: string;
}

export class UpsertPersonDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  displayName: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  nickname?: string;

  @IsOptional()
  @IsIn(PERSON_ROLES)
  role?: PersonRole;

  @IsOptional()
  @IsBoolean()
  isPrimaryPartner?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => PartnerEssentialsDto)
  essentials?: PartnerEssentialsDto;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  notesSummary?: string;

  @IsOptional()
  @IsInt()
  @Min(3)
  @Max(365)
  checkInIntervalDays?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  lastTopic?: string;
}

export class TouchPersonContactDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  lastTopic?: string;
}

export class UpsertCircleMemberDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  id?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name: string;

  @IsString()
  @MinLength(1)
  @MaxLength(60)
  relation: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  lastTopic?: string;
}

export class UpsertPersonGoalDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  id?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(140)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  whyItMatters?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  nextMilestone?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  milestoneDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  howToSupport?: string;
}

export class CreateRelationshipNoteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  personId: string;

  @IsString()
  @MinLength(1)
  @MaxLength(1200)
  text: string;

  @IsOptional()
  @IsIn(NOTE_CATEGORIES)
  category?: NoteCategory;

  @IsOptional()
  @IsIn(NOTE_ORIGINS)
  origin?: NoteOrigin;

  @IsOptional()
  @IsBoolean()
  inInbox?: boolean;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  observedDate?: string;
}

export class UpdateRelationshipNoteDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(1200)
  text?: string;

  @IsOptional()
  @IsIn(NOTE_CATEGORIES)
  category?: NoteCategory;

  @IsOptional()
  @IsIn(NOTE_ORIGINS)
  origin?: NoteOrigin;

  @IsOptional()
  @IsBoolean()
  confirmed?: boolean;

  @IsOptional()
  @IsBoolean()
  inInbox?: boolean;

  @IsOptional()
  @IsBoolean()
  markReviewed?: boolean;
}

export class CreateRelationshipThreadDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  personId: string;

  @IsString()
  @MinLength(1)
  @MaxLength(180)
  title: string;

  @IsOptional()
  @IsIn(THREAD_KINDS)
  kind?: ThreadKind;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  targetDate?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  followUpDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(800)
  details?: string;

  @IsOptional()
  @IsBoolean()
  savedForHardDays?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  celebrationNote?: string;
}

export class UpdateRelationshipThreadDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  title?: string;

  @IsOptional()
  @IsIn(THREAD_STATUSES)
  status?: ThreadStatus;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  targetDate?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  followUpDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(800)
  details?: string;

  @IsOptional()
  @IsBoolean()
  savedForHardDays?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  celebrationNote?: string;
}
