import { IsString, MaxLength } from 'class-validator';

/** Meta de um ano ("Metas por Ano"); texto vazio apaga a meta */
export class SetYearlyGoalDto {
  @IsString()
  @MaxLength(200)
  goal!: string;
}
