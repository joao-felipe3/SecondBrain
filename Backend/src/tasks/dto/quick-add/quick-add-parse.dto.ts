import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class QuickAddProjectDto {
  @IsString()
  @MaxLength(64)
  id!: string;

  @IsString()
  @MaxLength(120)
  name!: string;
}

export class QuickAddParseDto {
  /** A frase digitada. */
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  text!: string;

  /** Dia local do cliente (AAAA-MM-DD): o servidor nunca calcula "hoje". */
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  today!: string;

  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => QuickAddProjectDto)
  projects!: QuickAddProjectDto[];

  @IsOptional()
  @IsString()
  @MaxLength(64)
  userId?: string;
}
