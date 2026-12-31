import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamificationModule } from '../gamification/gamification.module';
import { RoutineModule } from '../routine/routine.module';
import { TrainingExercise, TrainingExerciseSchema } from './schemas/training-exercise.schema';
import { TrainingMacrocycle, TrainingMacrocycleSchema } from './schemas/training-macrocycle.schema';
import { TrainingMicrocycle, TrainingMicrocycleSchema } from './schemas/training-microcycle.schema';
import { TrainingPainLog, TrainingPainLogSchema } from './schemas/training-pain-log.schema';
import { TrainingWorkoutLog, TrainingWorkoutLogSchema } from './schemas/training-workout-log.schema';
import { TrainingWorkoutController } from './training-workout.controller';
import { TrainingWorkoutService } from './training-workout.service';
import { TrainingController } from './training.controller';
import { TrainingService } from './training.service';

const trainingFeature = MongooseModule.forFeature([
  { name: TrainingExercise.name, schema: TrainingExerciseSchema },
  { name: TrainingMacrocycle.name, schema: TrainingMacrocycleSchema },
  { name: TrainingMicrocycle.name, schema: TrainingMicrocycleSchema },
  { name: TrainingWorkoutLog.name, schema: TrainingWorkoutLogSchema },
  { name: TrainingPainLog.name, schema: TrainingPainLogSchema },
]);

@Module({
  imports: [trainingFeature, RoutineModule, GamificationModule],
  controllers: [TrainingController, TrainingWorkoutController],
  providers: [TrainingService, TrainingWorkoutService],
  exports: [TrainingService, TrainingWorkoutService, trainingFeature],
})
export class TrainingModule {}
