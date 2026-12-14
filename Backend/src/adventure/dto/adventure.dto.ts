import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import type { QuestKind } from '../adventure.types';

export class ChooseQuestDto {
  @IsIn(['gather', 'hunt'])
  kind!: QuestKind;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  taskId!: string;
}

export class DecideDto {
  /** ausente ou nulo: a pausa foi pulada */
  @IsOptional()
  @IsString()
  @MaxLength(32)
  optionId?: string | null;
}
