import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsISO8601,
  IsMongoId,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { LINK_KINDS, type LinkKind } from '../rules/link.util';

export class SuggestionsQueryDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  day!: string;
}

export class AcceptSuggestionDto {
  @IsOptional()
  @IsMongoId()
  taskId?: string;

  @IsOptional()
  @IsISO8601()
  startedAt?: string;

  @IsOptional()
  @IsISO8601()
  endedAt?: string;
}

export class AcceptManyDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsMongoId({ each: true })
  ids!: string[];
}

export class CreateLinkDto {
  @IsIn(LINK_KINDS)
  kind!: LinkKind;

  @IsString()
  @MinLength(1)
  @MaxLength(400)
  value!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  branch?: string;
}
