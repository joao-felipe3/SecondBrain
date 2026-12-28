import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamificationModule } from '../gamification/gamification.module';
import { EffortLog, EffortLogSchema } from '../gamification/schemas/effort-log.schema';
import { SettingsModule } from '../settings/settings.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { FlowFeedback, FlowFeedbackSchema } from './schemas/flow-feedback.schema';
import { FlowLevelingService } from './services/flow-leveling.service';

/** À parte do MirrorModule, como CyclePlanModule e LightWeekModule: o Plano do dia também lê o Flow. */
@Module({
  imports: [
    GamificationModule,
    SettingsModule,
    TaskStoreModule,
    MongooseModule.forFeature([
      { name: FlowFeedback.name, schema: FlowFeedbackSchema },
      { name: EffortLog.name, schema: EffortLogSchema },
    ]),
  ],
  providers: [FlowLevelingService],
  exports: [FlowLevelingService],
})
export class FlowLevelingModule {}
