import { Module } from '@nestjs/common';
import { GamificationModule } from '../gamification/gamification.module';
import { PomodoroModule } from '../pomodoro/pomodoro.module';
import { ProjectsModule } from '../projects/projects.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { EvolutionController } from './evolution.controller';
import { EvolutionProjectsService } from './services/evolution-projects.service';
import { EvolutionTimeService } from './services/evolution-time.service';

/** Tela Evolução (Fase 17, item 3): gráficos do que a pessoa já registrou. */
@Module({
  imports: [GamificationModule, PomodoroModule, ProjectsModule, TaskStoreModule],
  controllers: [EvolutionController],
  providers: [EvolutionProjectsService, EvolutionTimeService],
})
export class EvolutionModule {}
