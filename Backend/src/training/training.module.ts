import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RoutineModule } from '../routine/routine.module';
import { TrainingExercise, TrainingExerciseSchema } from './schemas/training-exercise.schema';
import { TrainingMacrocycle, TrainingMacrocycleSchema } from './schemas/training-macrocycle.schema';
import { TrainingMicrocycle, TrainingMicrocycleSchema } from './schemas/training-microcycle.schema';
import { TrainingController } from './training.controller';
import { TrainingService } from './training.service';

const trainingFeature = MongooseModule.forFeature([
  { name: TrainingExercise.name, schema: TrainingExerciseSchema },
  { name: TrainingMacrocycle.name, schema: TrainingMacrocycleSchema },
  { name: TrainingMicrocycle.name, schema: TrainingMicrocycleSchema },
]);

@Module({
  imports: [trainingFeature, RoutineModule],
  controllers: [TrainingController],
  providers: [TrainingService],
  exports: [TrainingService, trainingFeature],
})
export class TrainingModule {}
