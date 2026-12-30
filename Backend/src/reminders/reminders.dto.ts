import { IsIn, IsInt, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export const REMINDER_ACTIONS = ['done', 'snooze'] as const;
export type ReminderAction = (typeof REMINDER_ACTIONS)[number];

export class ReminderActionDto {
  /** A chave que veio no aviso. */
  @IsString()
  @MinLength(20)
  @MaxLength(100)
  key!: string;

  @IsIn([...REMINDER_ACTIONS])
  action!: ReminderAction;
}

export class ReminderEffortDto {
  /** A chave que veio na resposta do "Concluir". */
  @IsString()
  @MinLength(20)
  @MaxLength(100)
  key!: string;

  @IsInt()
  @Min(1)
  @Max(10)
  rpe!: number;
}
