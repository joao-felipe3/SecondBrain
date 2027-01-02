import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  MAX_TRACK_MODULES,
  MODULE_KINDS,
  MODULE_STATUSES,
  PREREQUISITE_STATUSES,
  STUDY_COMPLEXITIES,
  TRACK_STATUSES,
  TUTOR_TONES,
  type PrerequisiteStatus,
  type StudyComplexity,
  type StudyModuleKind,
  type StudyModuleStatus,
  type TrackStatus,
  type TutorTone,
} from './academy.rules';
import {
  RESOURCE_KINDS,
  SUMMARY_DEPTHS,
  type StudyResourceKind,
  type StudySummaryDepth,
} from './academy-study.rules';

export class TutorConfigDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsIn(TUTOR_TONES)
  tone?: TutorTone;

  @IsOptional()
  @IsIn(STUDY_COMPLEXITIES)
  complexity?: StudyComplexity;
}

export class StudyPrivacyDto {
  @IsOptional()
  @IsBoolean()
  allowAi?: boolean;

  @IsOptional()
  @IsBoolean()
  shareBackground?: boolean;

  @IsOptional()
  @IsBoolean()
  shareStudyHistory?: boolean;

  @IsOptional()
  @IsBoolean()
  allowWebResearch?: boolean;

  @IsOptional()
  @IsBoolean()
  useMyNotes?: boolean;
}

export class CreateStudyTrackDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(140)
  title!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  topic!: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  goal?: string;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  currentBackground?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60)
  weeklyHours?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  projectId?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => TutorConfigDto)
  tutor?: TutorConfigDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => StudyPrivacyDto)
  privacy?: StudyPrivacyDto;
}

export class UpdateStudyTrackDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(140)
  title?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  topic?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  goal?: string;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  currentBackground?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60)
  weeklyHours?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  projectId?: string | null;

  @IsOptional()
  @IsIn(TRACK_STATUSES)
  status?: TrackStatus;

  @IsOptional()
  @ValidateNested()
  @Type(() => TutorConfigDto)
  tutor?: TutorConfigDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => StudyPrivacyDto)
  privacy?: StudyPrivacyDto;
}

/** O que falta saber para criar a trilha de um projeto de estudo: o resto vem do plano. */
export class StartStudyProjectDto {
  @IsOptional()
  @IsString()
  @MaxLength(600)
  currentBackground?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60)
  weeklyHours?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => StudyPrivacyDto)
  privacy?: StudyPrivacyDto;
}

export class SyncStudyProjectDto {
  /** O que a pessoa viu (`sync.fingerprint`). */
  @IsString()
  @MaxLength(64)
  fingerprint!: string;
}

export class GenerateRoadmapDto {
  @IsOptional()
  @IsBoolean()
  preserveCompleted?: boolean;
}

export class AddStudyModuleDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  summary?: string;

  @IsOptional()
  @IsIn(MODULE_KINDS)
  kind?: StudyModuleKind;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(15)
  @Max(360)
  estimatedMinutes?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @IsString({ each: true })
  @MaxLength(160, { each: true })
  objectives?: string[];
}

export class UpdateStudyModuleDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  summary?: string;

  @IsOptional()
  @IsIn(MODULE_KINDS)
  kind?: StudyModuleKind;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(15)
  @Max(360)
  estimatedMinutes?: number;

  @IsOptional()
  @IsIn(MODULE_STATUSES)
  status?: StudyModuleStatus;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @IsString({ each: true })
  @MaxLength(160, { each: true })
  objectives?: string[];
}

export class ReorderModulesDto {
  @IsArray()
  @ArrayMaxSize(MAX_TRACK_MODULES)
  @IsString({ each: true })
  moduleIds!: string[];
}

export class UpdatePrerequisiteDto {
  @IsIn(PREREQUISITE_STATUSES)
  status!: PrerequisiteStatus;
}

export class AddStudyResourceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  url!: string;

  @IsOptional()
  @IsIn(RESOURCE_KINDS)
  kind?: StudyResourceKind;

  @IsOptional()
  @IsString()
  @MaxLength(280)
  note?: string;
}

export class GenerateSummaryDto {
  @IsIn(SUMMARY_DEPTHS)
  depth!: StudySummaryDepth;
}

export class AskTutorDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1500)
  question!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  moduleId?: string | null;

  @IsOptional()
  @IsBoolean()
  useWeb?: boolean;
}
