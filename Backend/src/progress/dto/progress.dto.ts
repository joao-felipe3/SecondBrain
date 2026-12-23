import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsMongoId,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { LINK_KINDS, type LinkKind } from '../rules/link.util';

export class SuggestionsQueryDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  day!: string;
}

/** As outras sugestões que viram o mesmo trabalho e respondem junto. */
export class FusedDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsMongoId({ each: true })
  with?: string[];
}

export class SourceRuleDto {
  @IsBoolean()
  automatic!: boolean;
}

export class AcceptSuggestionDto extends FusedDto {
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

/** O que o Guardião manda: nada além da tarefa, da duração e do horário. */
export class WorkSpanDto {
  @IsMongoId()
  taskId!: string;

  @IsISO8601()
  startedAt!: string;

  @IsISO8601()
  endedAt!: string;

  @IsInt()
  @Min(0)
  @Max(86_400)
  activeSeconds!: number;
}

/** Palavras novas num arquivo vinculado: nem o nome do arquivo nem o texto. */
export class WritingSpanDto {
  @IsMongoId()
  taskId!: string;

  @IsISO8601()
  startedAt!: string;

  @IsISO8601()
  endedAt!: string;

  @IsInt()
  @Min(1)
  @Max(1_000_000)
  newWords!: number;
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
