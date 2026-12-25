import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { DAY_KEY } from '../routine/routine.util';
import { DUE_KINDS, DUE_LIMITS, type DueKind } from './due-item.schema';

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class DueItemDto {
  @ApiProperty({ example: 'Passaporte', maxLength: DUE_LIMITS.name })
  @Transform(trimmed)
  @IsString()
  @IsNotEmpty({ message: 'Dê um nome ao registro.' })
  @MaxLength(DUE_LIMITS.name)
  name!: string;

  @ApiProperty({ enum: DUE_KINDS })
  @IsIn([...DUE_KINDS])
  kind!: DueKind;

  @ApiProperty({ example: '2027-03-10' })
  @Matches(DAY_KEY, { message: 'O dia precisa ser AAAA-MM-DD' })
  dueOn!: string;

  @ApiPropertyOptional({ type: Number, nullable: true, description: 'null: uma vez só' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(DUE_LIMITS.everyMonths)
  everyMonths?: number | null;

  @ApiProperty({ description: 'Dias de antecedência do aviso' })
  @IsInt()
  @Min(0)
  @Max(DUE_LIMITS.noticeDays)
  noticeDays!: number;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(DUE_LIMITS.note)
  note?: string | null;
}

export class DueDoneDto {
  /** O dia local de quem resolve. */
  @ApiProperty({ example: '2026-12-25' })
  @Matches(DAY_KEY, { message: 'O dia precisa ser AAAA-MM-DD' })
  today!: string;
}
