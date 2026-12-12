import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamificationModule } from '../gamification/gamification.module';
import { SettingsModule } from '../settings/settings.module';
import { MonitoringEventsListener } from './listeners/monitoring-events.listener';
import { MonitoringController } from './monitoring.controller';
import { ContextSignal, ContextSignalSchema } from './schemas/context-signal.schema';
import {
  MonitoringPrivacyRule,
  MonitoringPrivacyRuleSchema,
} from './schemas/monitoring-privacy-rule.schema';
import { MonitoringPrivacyService } from './services/monitoring-privacy.service';
import { MonitoringSignalsService } from './services/monitoring-signals.service';

@Module({
  imports: [
    SettingsModule,
    GamificationModule,
    MongooseModule.forFeature([
      { name: MonitoringPrivacyRule.name, schema: MonitoringPrivacyRuleSchema },
      { name: ContextSignal.name, schema: ContextSignalSchema },
    ]),
  ],
  controllers: [MonitoringController],
  providers: [MonitoringPrivacyService, MonitoringSignalsService, MonitoringEventsListener],
  exports: [MonitoringPrivacyService, MonitoringSignalsService],
})
export class MonitoringModule {}
