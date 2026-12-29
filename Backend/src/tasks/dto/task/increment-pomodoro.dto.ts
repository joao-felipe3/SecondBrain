import { IsOptional, Matches } from 'class-validator';

export class IncrementPomodoroDto {
  /** Sorteado pela tela a cada pomodoro: o reenvio do mesmo pedido não soma duas vezes. */
  @IsOptional()
  @Matches(/^[\w-]{8,64}$/)
  operationId?: string;
}
