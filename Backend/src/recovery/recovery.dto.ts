import { IsIn, IsInt, IsISO8601, Max, Min } from 'class-validator';
import { RECOVERY_QUEST_IDS, type RecoveryQuestId } from './recovery.util';

export class CompleteRecoveryDto {
  @IsIn(RECOVERY_QUEST_IDS)
  quest!: RecoveryQuestId;

  /** Quanto tempo a pessoa ficou na quest. */
  @IsInt()
  @Min(0)
  @Max(86_400)
  seconds!: number;
}

/** A sequência de foco é identificada pela hora em que começou. */
export class BreakStretchDto {
  @IsISO8601()
  stretch!: string;
}

export const BREAK_ANSWERS = ['pause', 'snooze', 'bypass', 'over'] as const;
export type BreakAnswer = (typeof BREAK_ANSWERS)[number];

export class BreakAnswerDto extends BreakStretchDto {
  @IsIn(BREAK_ANSWERS)
  answer!: BreakAnswer;
}

export class BreakTakenDto extends BreakStretchDto {
  @IsInt()
  @Min(0)
  @Max(86_400)
  seconds!: number;
}
