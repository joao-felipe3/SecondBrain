import { IsIn, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import { HERO_MOODS, type HeroMood } from '../player.levels';

export class CheckinDto {
  @IsIn(HERO_MOODS as unknown as string[])
  mood!: HeroMood;
}

/** Texto = equipa, null = tira, ausente = não mexe. */
export class UpdateEquippedDto {
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(40)
  arma?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(40)
  capa?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(40)
  familiar?: string | null;
}
