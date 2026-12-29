import { BadRequestException, Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn, IsInt, IsISO8601, Max, Min } from 'class-validator';
import { DURABILITY_TUNING, FOOD_ANSWERS, SLEEP_ANSWERS } from '../rules/durability-rules.util';
import { CurrentUser } from '../../shared/user/current-user.decorator';
import { CharacterService } from '../services/character.service';
import { DurabilityService } from '../services/durability.service';

export class RecordDurabilitySignalDto {
  @IsIn(['sleep', 'food'])
  pillar!: 'sleep' | 'food';

  @IsIn([...SLEEP_ANSWERS, ...FOOD_ANSWERS])
  answer!: string;
}

export class MeasuredSleepDto {
  @IsInt()
  @Min(1)
  @Max(1440)
  minutes!: number;

  @IsISO8601()
  endedAt!: string;
}

@ApiTags('durability')
@Controller('durability')
export class DurabilityController {
  constructor(
    private readonly durability: DurabilityService,
    private readonly character: CharacterService,
  ) {}

  @Post('measured-sleep')
  @ApiOperation({ summary: 'Sono medido pelo celular (Fase 17, item 24); a resposta da pessoa vence' })
  measuredSleep(@CurrentUser() userId: string, @Body() body: MeasuredSleepDto) {
    return this.durability.recordMeasuredSleep(userId, body.minutes, new Date(body.endedAt));
  }

  // antes de `:userId`, que também casaria com este caminho
  @Get('measured-sleep')
  @ApiOperation({ summary: 'Quantas noites de sono medido o servidor guarda (Fase 17, item 29)' })
  keptSleep(@CurrentUser() userId: string) {
    return this.durability.measuredNights(userId);
  }

  @Delete('measured-sleep')
  @ApiOperation({ summary: 'Apagar o sono medido pelo celular; as respostas da pessoa ficam' })
  dropSleep(@CurrentUser() userId: string) {
    return this.durability.dropMeasuredSleep(userId);
  }

  @Get(':userId')
  @ApiOperation({ summary: 'Estado da Durabilidade (Sono, Alimentação, Ordem, dívida e bypass)' })
  async state(@Param('userId') userId: string) {
    return this.durability.state(userId, await this.character.settingsOf(userId));
  }

  @Post(':userId/signals')
  @ApiOperation({ summary: 'Registrar toque manual de Sono (bem/ok/mal) ou Alimentação (comi/pulei)' })
  async recordSignal(@Param('userId') userId: string, @Body() body: RecordDurabilitySignalDto) {
    let value: number;
    if (body.pillar === 'sleep' && (SLEEP_ANSWERS as readonly string[]).includes(body.answer)) {
      value = DURABILITY_TUNING.sleep[body.answer as (typeof SLEEP_ANSWERS)[number]];
    } else if (body.pillar === 'food' && (FOOD_ANSWERS as readonly string[]).includes(body.answer)) {
      value = DURABILITY_TUNING.food[body.answer as (typeof FOOD_ANSWERS)[number]];
    } else {
      throw new BadRequestException('Resposta inválida para o pilar informado.');
    }
    await this.durability.recordSignal(userId, body.pillar, value, 'manual');
    return this.durability.state(userId, await this.character.settingsOf(userId));
  }

  @Post(':userId/bypass')
  @ApiOperation({ summary: 'Dispensar a penalidade de Durabilidade só para hoje' })
  async bypass(@Param('userId') userId: string) {
    await this.durability.bypassToday(userId);
    return this.durability.state(userId, await this.character.settingsOf(userId));
  }

  @Post(':userId/show-heavy')
  @ApiOperation({
    summary: 'Mostrar hoje as missões pesadas nas sugestões, mesmo com dívida de manutenção',
  })
  async showHeavy(@Param('userId') userId: string) {
    await this.durability.showHeavyToday(userId);
    return this.durability.state(userId, await this.character.settingsOf(userId));
  }
}
