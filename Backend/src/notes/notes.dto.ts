import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { NOTE_LIMITS } from './note.schema';

/** A nota inteira, como está na tela de quem escreveu. */
export class SaveNoteDto {
  @ApiProperty({ maxLength: NOTE_LIMITS.title })
  @IsString()
  @MaxLength(NOTE_LIMITS.title)
  title!: string;

  @ApiProperty({ maxLength: NOTE_LIMITS.body, description: 'Texto puro, com marcas simples' })
  @IsString()
  @MaxLength(NOTE_LIMITS.body, { message: 'A nota ficou longa demais. Divida em duas.' })
  body!: string;

  @ApiProperty({ description: 'Particular: nunca vai para a IA' })
  @IsBoolean()
  isPrivate!: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  areaId?: string | null;

  @ApiProperty({ description: 'A versão que esta aba conhecia; 0 para uma nota nova' })
  @IsInt()
  @Min(0)
  base!: number;

  @ApiProperty({ description: 'A aba que escreveu' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  editor!: string;

  @ApiProperty({ description: 'Quando a pessoa escreveu' })
  @IsISO8601()
  at!: string;

  @ApiPropertyOptional({ description: 'true: vai para a lixeira; sem isto, fica ou volta para a lista' })
  @IsOptional()
  @IsBoolean()
  deleted?: boolean;
}
