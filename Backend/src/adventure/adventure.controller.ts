import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CampaignProgressResponseDto,
  ChooseQuestDto,
  DecideDto,
  PartnerTalkDto,
  PlaceDto,
} from './dto/adventure.dto';
import { AdventureService, type AdventureView } from './services/adventure.service';

@ApiTags('adventure')
@Controller('adventure')
export class AdventureController {
  constructor(private readonly adventure: AdventureService) {}

  @Get('state/:userId')
  @ApiOperation({ summary: 'Campanha, acampamento aberto e decisão pendente' })
  getState(@Param('userId') userId: string): Promise<AdventureView> {
    return this.adventure.getView(userId);
  }

  @Get('campaign-progress/:userId')
  @ApiOperation({ summary: 'Marcos alcançados da campanha, sem criar estado novo' })
  @ApiOkResponse({ type: CampaignProgressResponseDto })
  getCampaignProgress(@Param('userId') userId: string) {
    return this.adventure.getCampaignProgress(userId);
  }

  @Post('quest/:userId')
  @ApiOperation({ summary: 'Escolher a quest do próximo foco' })
  chooseQuest(@Param('userId') userId: string, @Body() body: ChooseQuestDto) {
    return this.adventure.chooseQuest(userId, body.kind, body.taskId);
  }

  @Post('quest/:userId/clear')
  clearQuest(@Param('userId') userId: string) {
    return this.adventure.clearQuest(userId);
  }

  @Post('decision/:userId')
  @ApiOperation({ summary: 'Responder a decisão do acampamento, ou pular' })
  decide(@Param('userId') userId: string, @Body() body: DecideDto) {
    return this.adventure.decide(userId, body.optionId ?? null);
  }

  @Post('travel/:userId')
  @ApiOperation({ summary: 'Seguir para a próxima região, depois do final desta' })
  travel(@Param('userId') userId: string) {
    return this.adventure.travel(userId);
  }

  @Post('place/:userId')
  @ApiOperation({ summary: 'Visitar um lugar antigo, ou voltar à trilha' })
  goTo(@Param('userId') userId: string, @Body() body: PlaceDto) {
    return this.adventure.goTo(userId, body.placeId ?? null);
  }

  @Post('partner-talk/:userId')
  @ApiOperation({ summary: 'Uma conversa com o personagem querido chegou ao fim' })
  hearPartner(@Param('userId') userId: string, @Body() body: PartnerTalkDto) {
    return this.adventure.hearPartner(userId, body.chapter);
  }

  @Post('lamp/:userId')
  lightLamp(@Param('userId') userId: string) {
    return this.adventure.lightLamp(userId);
  }

  @Post('potion/:userId/brew')
  brew(@Param('userId') userId: string) {
    return this.adventure.brew(userId);
  }

  @Post('potion/:userId/drink')
  drink(@Param('userId') userId: string) {
    return this.adventure.drink(userId);
  }
}
