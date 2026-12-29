import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { SESSION_KINDS, type SessionKind } from '../pomodoro/pomodoro-session.schema';
import { MAX_SESSION_SECONDS } from '../pomodoro/pomodoro.service';

export class DeviceParamDto {
  @Matches(/^[\w-]{8,64}$/)
  device!: string;
}

export class NextSessionDto {
  @IsIn(SESSION_KINDS)
  kind!: SessionKind;

  @IsNumber()
  @Min(1)
  @Max(MAX_SESSION_SECONDS)
  seconds!: number;
}

export class UltradianBreakDto {
  @IsISO8601()
  stretch!: string;

  @IsNumber()
  @Min(0)
  @Max(MAX_SESSION_SECONDS)
  seconds!: number;
}

export class RunningClockDto {
  @IsIn(SESSION_KINDS)
  kind!: SessionKind;

  /** Quanto falta, e não a hora do fim: o relógio do aparelho pode estar errado. */
  @IsNumber()
  @Min(0)
  @Max(MAX_SESSION_SECONDS)
  secondsLeft!: number;

  @IsOptional()
  @IsBoolean()
  onPhone?: boolean;

  /** A missão do foco: é ela que o "Concluí" do aviso conclui. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  taskId?: string | null;

  /** A inscrição de push deste navegador: só nele o aviso oferece "Mais 10 min", que mexe neste relógio. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  endpoint?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => NextSessionDto)
  next?: NextSessionDto | null;

  /** Quanto falta para sugerir a pausa ultradiana, se for antes do fim. */
  @IsOptional()
  @ValidateNested()
  @Type(() => UltradianBreakDto)
  ultradian?: UltradianBreakDto | null;
}

export class EndedClockDto {
  @IsIn(SESSION_KINDS)
  kind!: SessionKind;

  /** A inscrição de push deste navegador, quando ele já mostrou o fim por conta própria. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  shownOn?: string | null;
}

/** Sem `running`, nada corre neste navegador. `ended` só vem quando o tempo acabou com a tela acordada. */
export class AnnounceClockDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => RunningClockDto)
  running?: RunningClockDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => EndedClockDto)
  ended?: EndedClockDto | null;
}
