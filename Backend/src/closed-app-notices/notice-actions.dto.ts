import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';

/** `done`: "Concluí". `later`: "Mais 10 min". */
export const NOTICE_ACTIONS = ['done', 'later'] as const;
export type NoticeAction = (typeof NOTICE_ACTIONS)[number];

export class NoticeActionDto {
  /** A chave que veio no aviso. */
  @IsString()
  @MinLength(20)
  @MaxLength(100)
  key!: string;

  @IsIn([...NOTICE_ACTIONS])
  action!: NoticeAction;
}
