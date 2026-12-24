import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DEFAULT_USER_ID } from '../shared/user/default-user';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { PushTestDto } from './push.dto';
import { PushService, type PushTestResult } from './push.service';

@ApiTags('notifications-push')
@Controller('notifications/push')
export class PushController {
  constructor(private readonly push: PushService) {}

  @Get('vapid-key')
  getVapidKey(): { publicKey: string | null; configured: boolean } {
    return this.push.getVapidPublicKey();
  }

  @Post('subscribe')
  subscribeDefault(
    @Body()
    body: {
      userId?: string;
      endpoint: string;
      keys: { p256dh: string; auth: string };
    },
  ): Promise<{ ok: true }> {
    return this.push.subscribe(body.userId || DEFAULT_USER_ID, {
      endpoint: body.endpoint,
      keys: body.keys,
    });
  }

  @Post('subscribe/:userId')
  subscribeForUser(
    @Param('userId') userId: string,
    @Body() body: { endpoint: string; keys: { p256dh: string; auth: string } },
  ): Promise<{ ok: true }> {
    return this.push.subscribe(userId, body);
  }

  @Post('test')
  @HttpCode(200)
  @ApiOperation({ summary: 'Enviar um aviso de teste ao aparelho que pediu e dizer por que não deu' })
  test(@CurrentUser() userId: string, @Body() body: PushTestDto): Promise<PushTestResult> {
    return this.push.sendTest(userId, body.endpoint);
  }

  @Delete('subscribe')
  unsubscribe(@Body() body: { userId?: string; endpoint: string }): Promise<{ ok: true }> {
    return this.push.unsubscribe(body.userId || DEFAULT_USER_ID, body.endpoint);
  }
}
