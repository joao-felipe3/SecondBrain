import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RoutineModule } from '../routine/routine.module';
import { SettingsModule } from '../settings/settings.module';
import { PushController } from './push.controller';
import { PushService } from './push.service';
import { PushSubscription, PushSubscriptionSchema } from './schemas/push-subscription.schema';

@Module({
  imports: [
    SettingsModule,
    RoutineModule,
    MongooseModule.forFeature([
      { name: PushSubscription.name, schema: PushSubscriptionSchema },
    ]),
  ],
  controllers: [PushController],
  providers: [PushService],
  exports: [PushService],
})
export class NotificationsPushModule {}
