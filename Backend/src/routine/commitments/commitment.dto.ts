import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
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
import { DAY_KEY } from '../routine.util';
import { REPEAT_UNITS, type RepeatUnit } from './commitment-repeat.util';
import { COMMITMENT_LIMITS } from './commitment.schema';

const DAY_MESSAGE = 'O dia precisa ser AAAA-MM-DD';

/** Texto vazio é o mesmo que tirar. */
const blankIsNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

export class CommitmentRepeatDto {
  @IsIn(REPEAT_UNITS)
  unit!: RepeatUnit;

  @IsInt()
  @Min(1)
  @Max(COMMITMENT_LIMITS.every)
  every!: number;

  /** Só vem quando se desfaz uma mudança; sem ele, vale o dia do mês do compromisso. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  day?: number;

  @IsOptional()
  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  until?: string | null;
}

export class CreateCommitmentDto {
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Dê um nome ao compromisso.' })
  @MaxLength(80)
  name!: string;

  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  date!: string;

  @IsInt()
  @Min(0)
  @Max(1439)
  startMinute!: number;

  @IsInt()
  @Min(5)
  @Max(1440)
  durationMinutes!: number;

  @IsOptional()
  @Transform(blankIsNull)
  @IsString()
  @MaxLength(COMMITMENT_LIMITS.place)
  place?: string | null;

  @IsOptional()
  @Transform(blankIsNull)
  @IsString()
  @MaxLength(COMMITMENT_LIMITS.note)
  note?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(COMMITMENT_LIMITS.noticeMinutes)
  noticeMinutes?: number | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => CommitmentRepeatDto)
  repeat?: CommitmentRepeatDto | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(COMMITMENT_LIMITS.exceptions)
  @Matches(DAY_KEY, { each: true, message: DAY_MESSAGE })
  exceptions?: string[];
}

export class UpdateCommitmentDto extends PartialType(CreateCommitmentDto) {}

export class CommitmentIndexDto {
  /** O dia de hoje no aparelho. */
  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  today!: string;
}

export class CommitmentRangeDto {
  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  from!: string;

  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  to!: string;
}

export const OCCURRENCE_SCOPES = ['one', 'following'] as const;
export type OccurrenceScope = (typeof OCCURRENCE_SCOPES)[number];

/** Numa série, em que dia se mexeu e o que isso muda. Sem os dois, a mudança vale para o registro inteiro. */
export class OccurrenceDto {
  @IsOptional()
  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  on?: string;

  @IsOptional()
  @IsIn(OCCURRENCE_SCOPES)
  scope?: OccurrenceScope;
}
