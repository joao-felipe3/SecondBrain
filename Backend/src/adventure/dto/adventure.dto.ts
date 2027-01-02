import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import type { QuestKind, RegionId } from '../adventure.types';
import type { CampaignMilestoneId } from '../rules/campaign-progress.util';
import { PARTNER_LIMITS } from '../../partner-character/partner-character.schema';

export class CampaignProgressRegionDto {
  @ApiProperty({ enum: ['forest', 'mines', 'swamp', 'ruins', 'salao'] })
  id!: RegionId;

  @ApiProperty({ enum: ['active', 'completed'] })
  status!: 'active' | 'completed';
}

export class CampaignProgressResponseDto {
  @ApiProperty({ type: [CampaignProgressRegionDto] })
  regions!: CampaignProgressRegionDto[];

  @ApiProperty({
    enum: ['orvalho-salva', 'grolm-livre', 'nara-de-volta'],
    isArray: true,
  })
  milestones!: CampaignMilestoneId[];
}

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

export class PartnerTalkDto {
  /** a conversa que chegou ao fim, a partir de 1 */
  @IsInt()
  @Min(1)
  @Max(PARTNER_LIMITS.chapters)
  chapter!: number;
}

export class PlaceDto {
  /** ausente ou nulo: voltar à trilha */
  @IsOptional()
  @IsString()
  @MaxLength(32)
  placeId?: string | null;
}
