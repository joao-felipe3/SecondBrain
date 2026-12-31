import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { MUSCLE_GROUPS, type MuscleGroup } from '../training.types';

/**
 * Catálogo de exercícios com grupo muscular, equipamento, observações e substitutos (Fase 19, item 23).
 */
@Schema({ collection: 'training_exercises', timestamps: true })
export class TrainingExercise extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  name: string;

  @Prop({ required: true, enum: MUSCLE_GROUPS, default: 'full_body' })
  muscleGroup: MuscleGroup;

  @Prop({ type: [String], enum: MUSCLE_GROUPS, default: [] })
  secondaryMuscles: MuscleGroup[];

  @Prop({ type: [String], default: [] })
  equipment: string[];

  @Prop({ trim: true, maxlength: 500, default: '' })
  notes: string;

  @Prop({ type: [String], default: [] })
  substitutes: string[];

  @Prop({ default: false })
  isCardio: boolean;

  @Prop({ default: false })
  archived: boolean;

  createdAt?: Date;
  updatedAt?: Date;
}

export const TrainingExerciseSchema = SchemaFactory.createForClass(TrainingExercise);
TrainingExerciseSchema.index({ userId: 1, muscleGroup: 1, name: 1 });
