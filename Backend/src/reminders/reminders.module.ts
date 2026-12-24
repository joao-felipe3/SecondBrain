import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamificationModule } from '../gamification/gamification.module';
import { NotificationsPushModule } from '../notifications-push/notifications-push.module';
import { TasksModule } from '../tasks/tasks.module';
import { ReminderKey, ReminderKeySchema } from './reminder-key.schema';
import { RemindersController } from './reminders.controller';
import { RemindersService } from './reminders.service';

@Module({
  imports: [
    GamificationModule,
    NotificationsPushModule,
    TasksModule,
    MongooseModule.forFeature([{ name: ReminderKey.name, schema: ReminderKeySchema }]),
  ],
  controllers: [RemindersController],
  providers: [RemindersService],
})
export class RemindersModule {}
