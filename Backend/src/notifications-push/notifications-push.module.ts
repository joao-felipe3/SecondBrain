import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamificationModule } from '../gamification/gamification.module';
import { DayClosing, DayClosingSchema } from '../routine/closing/day-closing.schema';
import { RoutineModule } from '../routine/routine.module';
import { SettingsModule } from '../settings/settings.module';
import { PushController } from './push.controller';
import { PushService } from './push.service';
import { PushSubscription, PushSubscriptionSchema } from './schemas/push-subscription.schema';
import { ShutdownReminderService } from './shutdown-reminder.service';

@Module({
  imports: [
    SettingsModule,
    RoutineModule,
    GamificationModule,
    MongooseModule.forFeature([
      { name: PushSubscription.name, schema: PushSubscriptionSchema },
      { name: DayClosing.name, schema: DayClosingSchema },
    ]),
  ],
  controllers: [PushController],
  providers: [PushService, ShutdownReminderService],
  exports: [PushService],
})
export class NotificationsPushModule {}
