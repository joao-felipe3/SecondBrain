import { Body, Controller, Delete, Get, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { SavePartnerCharacterDto } from './partner-character.dto';
import { PartnerCharacterService, type PartnerCharacterView } from './partner-character.service';

@ApiTags('partner-character')
@Controller('partner-character')
export class PartnerCharacterController {
  constructor(private readonly partner: PartnerCharacterService) {}

  @Get()
  @ApiOperation({ summary: 'Alguém querido como personagem da campanha, se houver' })
  async find(@CurrentUser() userId: string): Promise<{ partner: PartnerCharacterView | null }> {
    return { partner: await this.partner.find(userId) };
  }

  @Put()
  @ApiOperation({ summary: 'Criar ou mudar o personagem: nome, falas e imagens' })
  async save(@CurrentUser() userId: string, @Body() body: SavePartnerCharacterDto) {
    return { partner: await this.partner.save(userId, body) };
  }

  @Delete()
  @ApiOperation({ summary: 'Tirar o personagem do app, com as imagens' })
  async remove(@CurrentUser() userId: string) {
    await this.partner.remove(userId);
    return { partner: null };
  }
}
