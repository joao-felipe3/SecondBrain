import { Body, Controller, Delete, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { AddWellbeingDto, WellbeingSettingsDto } from './wellbeing.dto';
import { WellbeingService } from './wellbeing.service';

@ApiTags('wellbeing')
@Controller('wellbeing')
export class WellbeingController {
  constructor(private readonly wellbeing: WellbeingService) {}

  @Get()
  @ApiOperation({ summary: 'Registros recentes de peso, exercício e energia, e as preferências' })
  view(@CurrentUser() userId: string) {
    return this.wellbeing.view(userId);
  }

  @Post('entries')
  @HttpCode(200)
  @ApiOperation({ summary: 'Guardar registros (enviar de novo não duplica)' })
  add(@CurrentUser() userId: string, @Body() body: AddWellbeingDto) {
    return this.wellbeing.add(userId, body.entries);
  }

  @Post('settings')
  @HttpCode(204)
  @ApiOperation({ summary: 'Guardar se o corpo do herói segue os registros, e a base de peso' })
  settings(@CurrentUser() userId: string, @Body() body: WellbeingSettingsDto) {
    return this.wellbeing.saveSettings(userId, body);
  }

  @Delete()
  @HttpCode(204)
  @ApiOperation({ summary: 'Apagar todos os registros e preferências, sem volta' })
  clear(@CurrentUser() userId: string) {
    return this.wellbeing.clear(userId);
  }
}
