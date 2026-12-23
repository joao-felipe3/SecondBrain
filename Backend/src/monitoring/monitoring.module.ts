import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AIModule } from '../ai/ai.module';
import { CombatModule } from '../combat/combat.module';
import { GamificationModule } from '../gamification/gamification.module';
import { PomodoroModule } from '../pomodoro/pomodoro.module';
import { ProgressModule } from '../progress/progress.module';
import { ProjectStoreModule } from '../projects/repositories/project-store.module';
import { RoutineModule } from '../routine/routine.module';
import { SettingsModule } from '../settings/settings.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { MonitoringEventsListener } from './listeners/monitoring-events.listener';
import { FocusContractController } from './focus-contract.controller';
import { SourceLockController } from './source-lock.controller';
import { SourceUnlockService } from './services/source-unlock.service';
import { MonitoringController } from './monitoring.controller';
import { ContextSignal, ContextSignalSchema } from './schemas/context-signal.schema';
import { EmaCheckin, EmaCheckinSchema } from './schemas/ema-checkin.schema';
import { FocusContract, FocusContractSchema } from './schemas/focus-contract.schema';
import { GuardianConfig, GuardianConfigSchema } from './schemas/guardian-config.schema';
import { GuardianFocus, GuardianFocusSchema } from './schemas/guardian-focus.schema';
import { IfThenRule, IfThenRuleSchema } from './schemas/if-then-rule.schema';
import { InterventionLog, InterventionLogSchema } from './schemas/intervention-log.schema';
import {
  MonitoringPrivacyRule,
  MonitoringPrivacyRuleSchema,
} from './schemas/monitoring-privacy-rule.schema';
import { EmaService } from './services/ema.service';
import { FocusContractService } from './services/focus-contract.service';
import { GuardianConfigService } from './services/guardian-config.service';
import { GuardianFocusService } from './services/guardian-focus.service';
import { GuardianReportService } from './services/guardian-report.service';
import { GuardianSignalsService } from './services/guardian-signals.service';
import { IfThenRulesService } from './services/if-then-rules.service';
import { InterventionEngineService } from './services/intervention-engine.service';
import { MonitoringPrivacyService } from './services/monitoring-privacy.service';
import { MonitoringSignalsService } from './services/monitoring-signals.service';
import { RuleDraftService } from './services/rule-draft.service';
import { SignalClassifierService } from './services/signal-classifier.service';

@Module({
  imports: [
    AIModule,
    CombatModule,
    SettingsModule,
    GamificationModule,
    PomodoroModule,
    ProgressModule,
    RoutineModule,
    TaskStoreModule,
    ProjectStoreModule,
    MongooseModule.forFeature([
      { name: MonitoringPrivacyRule.name, schema: MonitoringPrivacyRuleSchema },
      { name: ContextSignal.name, schema: ContextSignalSchema },
      { name: IfThenRule.name, schema: IfThenRuleSchema },
      { name: InterventionLog.name, schema: InterventionLogSchema },
      { name: GuardianConfig.name, schema: GuardianConfigSchema },
      { name: GuardianFocus.name, schema: GuardianFocusSchema },
      { name: FocusContract.name, schema: FocusContractSchema },
      { name: EmaCheckin.name, schema: EmaCheckinSchema },
    ]),
  ],
  controllers: [MonitoringController, FocusContractController, SourceLockController],
  providers: [
    MonitoringPrivacyService,
    SignalClassifierService,
    InterventionEngineService,
    IfThenRulesService,
    GuardianConfigService,
    GuardianFocusService,
    GuardianSignalsService,
    GuardianReportService,
    FocusContractService,
    SourceUnlockService,
    RuleDraftService,
    MonitoringSignalsService,
    MonitoringEventsListener,
    EmaService,
  ],
  exports: [
    MonitoringPrivacyService,
    SignalClassifierService,
    InterventionEngineService,
    IfThenRulesService,
    MonitoringSignalsService,
    EmaService,
    FocusContractService,
  ],
})
export class MonitoringModule {}
