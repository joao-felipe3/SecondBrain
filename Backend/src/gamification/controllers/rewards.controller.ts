import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RewardsService } from '../services/rewards.service';
import { CreateRewardDto, RedeemRewardDto, UpdateRewardDto } from '../dto/reward.dto';

@ApiTags('rewards')
@Controller('rewards')
export class RewardsController {
  constructor(private readonly rewards: RewardsService) {}

  @Get(':userId')
  @ApiOperation({ summary: 'Recompensas do usuário, com as compras da semana' })
  list(@Param('userId') userId: string) {
    return this.rewards.list(userId);
  }

  @Post(':userId')
  @ApiOperation({ summary: 'Cadastrar uma recompensa (nome, preço em moedas, limite por semana)' })
  create(@Param('userId') userId: string, @Body() dto: CreateRewardDto) {
    return this.rewards.create(userId, dto);
  }

  @Patch(':userId/:id')
  @ApiOperation({ summary: 'Editar uma recompensa' })
  update(@Param('userId') userId: string, @Param('id') id: string, @Body() dto: UpdateRewardDto) {
    return this.rewards.update(userId, id, dto);
  }

  @Delete(':userId/:id')
  @ApiOperation({ summary: 'Apagar uma recompensa (as compras ficam no histórico)' })
  remove(@Param('userId') userId: string, @Param('id') id: string) {
    return this.rewards.remove(userId, id);
  }

  @Post(':userId/:id/redeem')
  @ApiOperation({ summary: 'Comprar uma recompensa com moedas (saldo e limite da semana)' })
  redeem(@Param('userId') userId: string, @Param('id') id: string, @Body() body?: RedeemRewardDto) {
    return this.rewards.redeem(userId, id, new Date(), body?.requestId);
  }
}
