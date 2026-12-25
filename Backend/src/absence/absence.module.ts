import { Module } from '@nestjs/common';
import { CognitiveModule } from '../cognitive/cognitive.module';
import { GamificationModule } from '../gamification/gamification.module';
import { TasksModule } from '../tasks/tasks.module';
import { AbsenceController } from './absence.controller';
import { AbsenceService } from './absence.service';

@Module({
  imports: [CognitiveModule, GamificationModule, TasksModule],
  controllers: [AbsenceController],
  providers: [AbsenceService],
})
export class AbsenceModule {}
