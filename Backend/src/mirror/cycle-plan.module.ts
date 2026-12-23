import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamificationModule } from '../gamification/gamification.module';
import { PomodoroModule } from '../pomodoro/pomodoro.module';
import { ProjectStoreModule } from '../projects/repositories/project-store.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { LightWeekModule } from './light-week.module';
import { CyclePlan, CyclePlanSchema } from './schemas/cycle-plan.schema';
import { CyclePlanService } from './services/cycle-plan.service';

/** À parte do MirrorModule, como a semana leve: o Plano do dia também usa o plano. */
@Module({
  imports: [
    GamificationModule,
    LightWeekModule,
    PomodoroModule,
    ProjectStoreModule,
    TaskStoreModule,
    MongooseModule.forFeature([{ name: CyclePlan.name, schema: CyclePlanSchema }]),
  ],
  providers: [CyclePlanService],
  exports: [CyclePlanService],
})
export class CyclePlanModule {}
