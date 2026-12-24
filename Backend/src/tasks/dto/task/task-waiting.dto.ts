import { Transform, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

export class StartWaitingDto {
  /** De quem ou do quê a tarefa depende. */
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Diga de quem ou do que a tarefa depende.' })
  @MaxLength(120)
  for!: string;

  /** Dia de cobrar (AAAA-MM-DD); sem ele, a tarefa espera sem data. */
  @IsOptional()
  @Matches(DAY_KEY, { message: 'O dia de cobrar precisa ser AAAA-MM-DD' })
  followUpOn?: string | null;

  /** O dia de hoje no aparelho. */
  @Matches(DAY_KEY, { message: 'O dia precisa ser AAAA-MM-DD' })
  today!: string;
}

export class EndWaitingDto {
  @Matches(DAY_KEY, { message: 'O dia precisa ser AAAA-MM-DD' })
  today!: string;

  /** `Date#getTimezoneOffset()` do aparelho. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-840)
  @Max(840)
  tzOffsetMinutes?: number;
}
