import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { AnnounceClockDto, DeviceParamDto } from './running-sessions.dto';
import { RunningSessionsService } from './running-sessions.service';

@ApiTags('pomodoro')
@Controller('running-sessions')
export class RunningSessionsController {
  constructor(private readonly sessions: RunningSessionsService) {}

  @Get(':device/others')
  @ApiOperation({ summary: 'O que corre no cronômetro dos outros aparelhos' })
  others(@CurrentUser() userId: string, @Param() { device }: DeviceParamDto) {
    return this.sessions.others(userId, device);
  }

  @Put(':device')
  @ApiOperation({
    summary: 'O que corre no cronômetro deste navegador, para avisar o fim com o app fechado',
  })
  async announce(
    @CurrentUser() userId: string,
    @Param() { device }: DeviceParamDto,
    @Body() body: AnnounceClockDto,
  ) {
    await this.sessions.announce(userId, device, body);
    return { ok: true };
  }
}
