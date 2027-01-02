import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { NOTE_LIMITS, NOTE_LINK_KINDS, type NoteLink } from './note.schema';

export class NoteLinkDto implements NoteLink {
  @ApiProperty({ enum: NOTE_LINK_KINDS })
  @IsIn(NOTE_LINK_KINDS)
  kind!: NoteLink['kind'];

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  id!: string;
}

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

  // sem eles (um app ainda não atualizado), o que está guardado continua
  @ApiPropertyOptional({ type: [String], maxItems: NOTE_LIMITS.tags })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(NOTE_LIMITS.tags)
  @IsString({ each: true })
  @MaxLength(NOTE_LIMITS.tag, { each: true })
  tags?: string[];

  @ApiPropertyOptional({ description: 'Fixada no alto da lista' })
  @IsOptional()
  @IsBoolean()
  pinned?: boolean;

  @ApiPropertyOptional({ type: [NoteLinkDto], maxItems: NOTE_LIMITS.links })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(NOTE_LIMITS.links)
  @ValidateNested({ each: true })
  @Type(() => NoteLinkDto)
  links?: NoteLinkDto[];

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
