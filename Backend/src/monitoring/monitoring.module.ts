import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AIModule } from '../ai/ai.module';
import { GamificationModule } from '../gamification/gamification.module';
import { ProjectStoreModule } from '../projects/repositories/project-store.module';
import { SettingsModule } from '../settings/settings.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { MonitoringEventsListener } from './listeners/monitoring-events.listener';
import { MonitoringController } from './monitoring.controller';
import { ContextSignal, ContextSignalSchema } from './schemas/context-signal.schema';
import { IfThenRule, IfThenRuleSchema } from './schemas/if-then-rule.schema';
import { InterventionLog, InterventionLogSchema } from './schemas/intervention-log.schema';
import {
  MonitoringPrivacyRule,
  MonitoringPrivacyRuleSchema,
} from './schemas/monitoring-privacy-rule.schema';
import { IfThenRulesService } from './services/if-then-rules.service';
import { InterventionEngineService } from './services/intervention-engine.service';
import { MonitoringPrivacyService } from './services/monitoring-privacy.service';
import { MonitoringSignalsService } from './services/monitoring-signals.service';
import { SignalClassifierService } from './services/signal-classifier.service';

@Module({
  imports: [
    AIModule,
    SettingsModule,
    GamificationModule,
    TaskStoreModule,
    ProjectStoreModule,
    MongooseModule.forFeature([
      { name: MonitoringPrivacyRule.name, schema: MonitoringPrivacyRuleSchema },
      { name: ContextSignal.name, schema: ContextSignalSchema },
      { name: IfThenRule.name, schema: IfThenRuleSchema },
      { name: InterventionLog.name, schema: InterventionLogSchema },
    ]),
  ],
  controllers: [MonitoringController],
  providers: [
    MonitoringPrivacyService,
    SignalClassifierService,
    InterventionEngineService,
    IfThenRulesService,
    MonitoringSignalsService,
    MonitoringEventsListener,
  ],
  exports: [
    MonitoringPrivacyService,
    SignalClassifierService,
    InterventionEngineService,
    IfThenRulesService,
    MonitoringSignalsService,
  ],
})
export class MonitoringModule {}
