import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AIModule } from '../ai/ai.module';
import { ChroniclesModule } from '../chronicles/chronicles.module';
import { GamificationModule } from '../gamification/gamification.module';
import { MonitoringModule } from '../monitoring/monitoring.module';
import { ProjectStoreModule } from '../projects/repositories/project-store.module';
import { SettingsModule } from '../settings/settings.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { CognitiveController } from './cognitive.controller';
import { BrainDumpItem, BrainDumpItemSchema } from './schemas/brain-dump-item.schema';
import { FreshStartLog, FreshStartLogSchema } from './schemas/fresh-start-log.schema';
import { WoopPlan, WoopPlanSchema } from './schemas/woop-plan.schema';
import { BrainDumpService } from './services/brain-dump.service';
import { FreshStartService } from './services/fresh-start.service';
import { WoopService } from './services/woop.service';

@Module({
  imports: [
    AIModule,
    ChroniclesModule,
    GamificationModule,
    MonitoringModule,
    ProjectStoreModule,
    SettingsModule,
    TaskStoreModule,
    MongooseModule.forFeature([
      { name: BrainDumpItem.name, schema: BrainDumpItemSchema },
      { name: WoopPlan.name, schema: WoopPlanSchema },
      { name: FreshStartLog.name, schema: FreshStartLogSchema },
    ]),
  ],
  controllers: [CognitiveController],
  providers: [BrainDumpService, WoopService, FreshStartService],
  exports: [BrainDumpService, WoopService, FreshStartService],
})
export class CognitiveModule {}
