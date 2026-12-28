import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  Equals,
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsMongoId,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { DOPAMINE_CATEGORY_IDS, type DopamineCategoryId } from '../rules/dopamine-sources.util';
import {
  CONTRACT_APP_ACTIONS,
  CONTRACT_EVENT_KINDS,
  type ContractAppAction,
  type ContractEventKind,
} from '../rules/focus-contract.util';

export class CreateFocusContractDto {
  @IsISO8601()
  startsAt!: string;

  @IsISO8601()
  endsAt!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(DOPAMINE_CATEGORY_IDS.length)
  @ArrayUnique()
  @IsIn(DOPAMINE_CATEGORY_IDS, { each: true })
  categories!: DopamineCategoryId[];

  /** Quanto esperar entre pedir para sair e poder sair. */
  @IsInt()
  @Min(1)
  @Max(60)
  waitMinutes!: number;

  /** Saídas antecipadas aceitas em 7 dias. Com 0, só a emergência encerra. */
  @IsInt()
  @Min(0)
  @Max(7)
  weeklyExitLimit!: number;

  /** O que fazer com programas da lista: minimizar (padrão) ou pedir fechamento normal. */
  @IsOptional()
  @IsIn(CONTRACT_APP_ACTIONS)
  appAction?: ContractAppAction;

  /** A pessoa leu o resumo e confirmou. Sem isto, nada liga (ADR-019). */
  @Equals(true)
  confirmed!: true;
}

export class ConfirmExitDto {
  @IsString()
  @MaxLength(200)
  phrase!: string;
}

export class EmergencyDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;
}

export class ContractEventDto extends EmergencyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  clientEventId!: string;

  @IsMongoId()
  contractId!: string;

  @IsIn(CONTRACT_EVENT_KINDS)
  kind!: ContractEventKind;

  @IsISO8601()
  occurredAt!: string;
}
