import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamificationModule } from '../gamification/gamification.module';
import { JournalModule } from '../journal/journal.module';
import { MonitoringModule } from '../monitoring/monitoring.module';
import { PomodoroModule } from '../pomodoro/pomodoro.module';
import { ProjectStoreModule } from '../projects/repositories/project-store.module';
import { RoutineModule } from '../routine/routine.module';
import { SettingsModule } from '../settings/settings.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { CyclePlanModule } from './cycle-plan.module';
import { FlowLevelingModule } from './flow-leveling.module';
import { LightWeekModule } from './light-week.module';
import { StartHelpOutcomeListener } from './listeners/start-help-outcome.listener';
import { MirrorController } from './mirror.controller';
import { Debrief, DebriefSchema } from './schemas/debrief.schema';
import { PatternChoice, PatternChoiceSchema } from './schemas/pattern-choice.schema';
import { SelfProfile, SelfProfileSchema } from './schemas/self-profile.schema';
import { StartHelp, StartHelpSchema } from './schemas/start-help.schema';
import { Technique, TechniqueSchema } from './schemas/technique.schema';
import { DebriefService } from './services/debrief.service';
import { LoadService } from './services/load.service';
import { PatternsService } from './services/patterns.service';
import { PortraitService } from './services/portrait.service';
import { StartHelpService } from './services/start-help.service';
import { TechniquesService } from './services/techniques.service';

/** Espelho Metacognitivo (Fase 15B): a conversa curta ao terminar e o que se aprende com ela. */
@Module({
  imports: [
    CyclePlanModule,
    FlowLevelingModule,
    GamificationModule,
    JournalModule,
    LightWeekModule,
    MonitoringModule,
    PomodoroModule,
    ProjectStoreModule,
    RoutineModule,
    SettingsModule,
    TaskStoreModule,
    MongooseModule.forFeature([
      { name: Debrief.name, schema: DebriefSchema },
      { name: PatternChoice.name, schema: PatternChoiceSchema },
      { name: SelfProfile.name, schema: SelfProfileSchema },
      { name: StartHelp.name, schema: StartHelpSchema },
      { name: Technique.name, schema: TechniqueSchema },
    ]),
  ],
  controllers: [MirrorController],
  providers: [
    DebriefService,
    LoadService,
    PatternsService,
    PortraitService,
    StartHelpOutcomeListener,
    StartHelpService,
    TechniquesService,
  ],
})
export class MirrorModule {}
