import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamificationModule } from '../gamification/gamification.module';
import { NotificationsPushModule } from '../notifications-push/notifications-push.module';
import { DueItem, DueItemSchema } from './due-item.schema';
import { DueItemsController } from './due-items.controller';
import { DueItemsService } from './due-items.service';
import { DueNoticesService } from './due-notices.service';

@Module({
  imports: [
    GamificationModule,
    NotificationsPushModule,
    MongooseModule.forFeature([{ name: DueItem.name, schema: DueItemSchema }]),
  ],
  controllers: [DueItemsController],
  providers: [DueItemsService, DueNoticesService],
})
export class DueItemsModule {}
