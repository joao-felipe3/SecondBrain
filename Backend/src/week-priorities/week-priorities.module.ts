import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { WeekPrioritiesController } from './week-priorities.controller';
import { WeekPriorities, WeekPrioritiesSchema } from './week-priorities.schema';
import { WeekPrioritiesService } from './week-priorities.service';

@Module({
  imports: [
    TaskStoreModule,
    MongooseModule.forFeature([{ name: WeekPriorities.name, schema: WeekPrioritiesSchema }]),
  ],
  controllers: [WeekPrioritiesController],
  providers: [WeekPrioritiesService],
})
export class WeekPrioritiesModule {}
