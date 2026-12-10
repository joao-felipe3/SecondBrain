import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DEFAULT_USER_ID } from '../shared/user/default-user';
import { PushService } from './push.service';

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

  @Delete('subscribe')
  unsubscribe(
    @Body() body: { userId?: string; endpoint: string },
  ): Promise<{ ok: true }> {
    return this.push.unsubscribe(body.userId || DEFAULT_USER_ID, body.endpoint);
  }
}
