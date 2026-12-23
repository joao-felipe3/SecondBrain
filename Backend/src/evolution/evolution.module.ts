import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamificationModule } from '../gamification/gamification.module';
import { ContextSignal, ContextSignalSchema } from '../monitoring/schemas/context-signal.schema';
import { EmaCheckin, EmaCheckinSchema } from '../monitoring/schemas/ema-checkin.schema';
import { PomodoroModule } from '../pomodoro/pomodoro.module';
import { ProjectsModule } from '../projects/projects.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { EvolutionController } from './evolution.controller';
import { EvolutionFocusService } from './services/evolution-focus.service';
import { EvolutionProjectsService } from './services/evolution-projects.service';
import { EvolutionTimeService } from './services/evolution-time.service';

/** Tela Evolução (Fase 17, item 3): gráficos do que a pessoa já registrou. */
@Module({
  imports: [
    GamificationModule,
    PomodoroModule,
    ProjectsModule,
    TaskStoreModule,
    // só leitura: quem grava os sinais e as respostas é o MonitoringModule
    MongooseModule.forFeature([
      { name: ContextSignal.name, schema: ContextSignalSchema },
      { name: EmaCheckin.name, schema: EmaCheckinSchema },
    ]),
  ],
  controllers: [EvolutionController],
  providers: [EvolutionFocusService, EvolutionProjectsService, EvolutionTimeService],
})
export class EvolutionModule {}
