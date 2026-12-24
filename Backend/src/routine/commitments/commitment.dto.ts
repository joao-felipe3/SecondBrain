import { PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { DAY_KEY } from '../routine.util';

const DAY_MESSAGE = 'O dia precisa ser AAAA-MM-DD';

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
}

export class UpdateCommitmentDto extends PartialType(CreateCommitmentDto) {}

export class CommitmentRangeDto {
  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  from!: string;

  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  to!: string;
}
