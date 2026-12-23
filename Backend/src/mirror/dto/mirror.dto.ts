import { IsIn, IsMongoId, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import {
  BOTTLENECKS,
  ESTIMATE_MISSES,
  WAYS,
  type Bottleneck,
  type EstimateMiss,
  type Way,
} from '../rules/debrief.util';

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export class ConversationQueryDto {
  /** O dia que está sendo encerrado (AAAA-MM-DD). Sem ele, hoje. */
  @IsOptional()
  @Matches(DAY)
  day?: string;
}

export class PatternKeyDto {
  @IsString()
  @MaxLength(200)
  key!: string;
}

/** Só categorias. Sem nenhuma resposta, a conversa conta como pulada. */
export class DebriefAnswerDto {
  @Matches(DAY)
  day!: string;

  @IsMongoId()
  taskId!: string;

  @IsOptional()
  @IsIn(BOTTLENECKS)
  bottleneck?: Bottleneck | null;

  @IsOptional()
  @IsIn(WAYS)
  worked?: Way | null;

  @IsOptional()
  @IsIn(ESTIMATE_MISSES)
  estimate?: EstimateMiss | null;

  @IsOptional()
  @IsIn(WAYS)
  fix?: Way | null;
}
