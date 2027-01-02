import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PARTNER_FRAME, PARTNER_LIMITS } from './partner-character.schema';

// só WebP em base64: o texto vai para `src` e para `url(...)`, então nada além disso pode passar ("UklGR" é o "RIFF")
const WEBP = /^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$/;

function IsWebp(): PropertyDecorator {
  const shape = Matches(WEBP, { message: 'A imagem precisa ser um WebP.' });
  const size = MaxLength(PARTNER_LIMITS.sheet, { message: 'Uma das imagens é grande demais.' });
  return (target, key) => {
    shape(target, key);
    size(target, key);
  };
}

class PartnerSheetDto {
  @ApiProperty()
  @IsWebp()
  sheet!: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(24)
  frames!: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(24)
  fps!: number;
}

class PartnerAnchorDto {
  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(PARTNER_FRAME)
  x!: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(PARTNER_FRAME)
  y!: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(PARTNER_FRAME)
  width!: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(PARTNER_FRAME)
  height!: number;
}

class PartnerAccessoryDto {
  @ApiProperty({ maxLength: PARTNER_LIMITS.name })
  @IsString()
  @IsNotEmpty()
  @MaxLength(PARTNER_LIMITS.name)
  name!: string;

  @ApiProperty()
  @IsWebp()
  avatar!: string;

  @ApiProperty()
  @IsWebp()
  face!: string;

  @ApiProperty()
  @IsWebp()
  portrait!: string;

  @ApiProperty()
  @IsWebp()
  idle!: string;

  @ApiProperty()
  @IsWebp()
  gesture!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsWebp()
  draw?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsWebp()
  gather?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsWebp()
  sit?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsWebp()
  walk?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsWebp()
  ending?: string;
}

class PartnerArtDto {
  @ApiProperty()
  @IsWebp()
  avatar!: string;

  @ApiProperty()
  @IsWebp()
  face!: string;

  @ApiProperty()
  @IsWebp()
  portrait!: string;

  @ApiProperty({ type: PartnerSheetDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => PartnerSheetDto)
  idle!: PartnerSheetDto;

  @ApiProperty({ type: PartnerSheetDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => PartnerSheetDto)
  gesture!: PartnerSheetDto;

  @ApiProperty({ type: PartnerAnchorDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => PartnerAnchorDto)
  anchor!: PartnerAnchorDto;

  @ApiPropertyOptional({ type: PartnerSheetDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PartnerSheetDto)
  draw?: PartnerSheetDto;

  @ApiPropertyOptional({ type: PartnerSheetDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PartnerSheetDto)
  gather?: PartnerSheetDto;

  @ApiPropertyOptional({ type: PartnerSheetDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PartnerSheetDto)
  sit?: PartnerSheetDto;

  @ApiPropertyOptional({ type: PartnerSheetDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PartnerSheetDto)
  walk?: PartnerSheetDto;

  @ApiPropertyOptional({ description: 'A cena do fim da campanha' })
  @IsOptional()
  @IsWebp()
  ending?: string;

  @ApiPropertyOptional({ type: PartnerAccessoryDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PartnerAccessoryDto)
  accessory?: PartnerAccessoryDto;
}

export class SavePartnerCharacterDto {
  @ApiProperty({ maxLength: PARTNER_LIMITS.name })
  @IsString()
  @IsNotEmpty({ message: 'Dê um nome ao personagem.' })
  @MaxLength(PARTNER_LIMITS.name)
  name!: string;

  @ApiPropertyOptional({ type: [String], maxItems: PARTNER_LIMITS.lines })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PARTNER_LIMITS.lines, { message: `São no máximo ${PARTNER_LIMITS.lines} falas.` })
  @IsString({ each: true })
  @MaxLength(PARTNER_LIMITS.line, {
    each: true,
    message: `Cada fala tem no máximo ${PARTNER_LIMITS.line} letras.`,
  })
  lines?: string[];

  @ApiPropertyOptional({ type: [String], maxItems: PARTNER_LIMITS.chapters })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PARTNER_LIMITS.chapters)
  @IsString({ each: true })
  @MaxLength(PARTNER_LIMITS.chapter, {
    each: true,
    message: `Cada conversa tem no máximo ${PARTNER_LIMITS.chapter} letras.`,
  })
  story?: string[];

  @ApiPropertyOptional({ description: 'O acessório está posto' })
  @IsOptional()
  @IsBoolean()
  wearing?: boolean;

  @ApiPropertyOptional({ type: PartnerArtDto, description: 'Sem ela, a arte guardada continua' })
  @IsOptional()
  @ValidateNested()
  @Type(() => PartnerArtDto)
  art?: PartnerArtDto;
}
