import { IsInt, IsOptional, Matches, Max, Min, ValidateIf } from 'class-validator';

export class JournalQueryDto {
  /** O último dia da página (AAAA-MM-DD). Sem ele, hoje. */
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/)
  to?: string;
}

export class QualityDto {
  /** De 1 a 5; `null` apaga a nota. */
  @ValidateIf((dto: QualityDto) => dto.quality !== null)
  @IsInt()
  @Min(1)
  @Max(5)
  quality!: number | null;
}
