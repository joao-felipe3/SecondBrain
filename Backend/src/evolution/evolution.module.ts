import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamificationModule } from '../gamification/gamification.module';
import { Debrief, DebriefSchema } from '../mirror/schemas/debrief.schema';
import { StartHelp, StartHelpSchema } from '../mirror/schemas/start-help.schema';
import { ContextSignal, ContextSignalSchema } from '../monitoring/schemas/context-signal.schema';
import { EmaCheckin, EmaCheckinSchema } from '../monitoring/schemas/ema-checkin.schema';
import { LifeAreasModule } from '../life-areas/life-areas.module';
import { PomodoroModule } from '../pomodoro/pomodoro.module';
import { ProjectsModule } from '../projects/projects.module';
import { SettingsModule } from '../settings/settings.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { EvolutionController } from './evolution.controller';
import { EvolutionFocusService } from './services/evolution-focus.service';
import { EvolutionMonthService } from './services/evolution-month.service';
import { EvolutionProjectsService } from './services/evolution-projects.service';
import { EvolutionTasksService } from './services/evolution-tasks.service';
import { EvolutionTimeService } from './services/evolution-time.service';

/** Tela Evolução (Fase 17, item 3): gráficos do que a pessoa já registrou. */
@Module({
  imports: [
    GamificationModule,
    LifeAreasModule,
    PomodoroModule,
    ProjectsModule,
    SettingsModule,
    TaskStoreModule,
    // só leitura: quem grava são o MonitoringModule e o MirrorModule
    MongooseModule.forFeature([
      { name: ContextSignal.name, schema: ContextSignalSchema },
      { name: Debrief.name, schema: DebriefSchema },
      { name: EmaCheckin.name, schema: EmaCheckinSchema },
      { name: StartHelp.name, schema: StartHelpSchema },
    ]),
  ],
  controllers: [EvolutionController],
  providers: [
    EvolutionFocusService,
    EvolutionMonthService,
    EvolutionProjectsService,
    EvolutionTasksService,
    EvolutionTimeService,
  ],
})
export class EvolutionModule {}
