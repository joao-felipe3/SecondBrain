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
  MinLength,
  ValidateNested,
} from 'class-validator';
import { WELLBEING_KINDS, type WellbeingKind } from './wellbeing.schema';

export class WellbeingEntryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  id!: string;

  @IsNumber()
  @Min(0)
  at!: number;

  @IsIn([...WELLBEING_KINDS])
  kind!: WellbeingKind;

  /** O maior valor aceito é o de exercício: 1440 minutos. */
  @IsNumber()
  @Min(0)
  @Max(1440)
  value!: number;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  activity?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  source?: string;
}

export class AddWellbeingDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => WellbeingEntryDto)
  entries!: WellbeingEntryDto[];
}

export class WellbeingSettingsDto {
  @IsBoolean()
  bodyFollowsLogs!: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(400)
  baselineKg?: number | null;
}
