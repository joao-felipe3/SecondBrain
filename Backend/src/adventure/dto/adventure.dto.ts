import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import type { QuestKind, RegionId } from '../adventure.types';
import type { CampaignMilestoneId } from '../rules/campaign-progress.util';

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

export class PlaceDto {
  /** ausente ou nulo: voltar à trilha */
  @IsOptional()
  @IsString()
  @MaxLength(32)
  placeId?: string | null;
}
