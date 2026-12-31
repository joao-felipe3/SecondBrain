import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import type { ResearchKind } from './relationship-ai.rules';

export class PreviewResearchDto {
  @ApiProperty()
  @IsString()
  personId!: string;

  @ApiProperty({ enum: ['gift', 'date', 'itinerary'] })
  @IsIn(['gift', 'date', 'itinerary'])
  kind!: ResearchKind;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(360)
  queryText?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  linkedNoteId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  maxBudgetBrl?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  whenHint?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  cityHint?: string;
}

export class ExecuteResearchDto {
  @ApiProperty()
  @IsString()
  personId!: string;

  @ApiProperty({ enum: ['gift', 'date', 'itinerary'] })
  @IsIn(['gift', 'date', 'itinerary'])
  kind!: ResearchKind;

  @ApiProperty({
    description: 'Texto exato aprovado pelo usuário após revisar a prévia mínima (Item 37)',
  })
  @IsString()
  @MaxLength(360)
  approvedPreviewText!: string;

  @ApiProperty({ description: 'Confirmação explícita da prévia antes de enviar (Item 37)' })
  @IsBoolean()
  previewConfirmed!: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  linkedNoteId?: string | null;
}
