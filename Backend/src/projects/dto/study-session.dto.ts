import { IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

/** Sessão de estudo registrada à mão (fora das tarefas e do pomodoro) */
export class LogStudySessionDto {
  @IsNumber()
  @Min(0.25)
  @Max(16)
  hours!: number;

  /** AAAA-MM-DD; sem data, é agora */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;

  /** pacote (folha) da WBS; sem pacote, conta só no ritmo */
  @IsOptional()
  @IsString()
  packageId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}
