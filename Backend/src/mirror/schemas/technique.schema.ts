import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import type { PatternContext } from '../rules/patterns.util';
import { TECHNIQUE_LIMITS } from '../rules/technique.util';

/** Uma nota de técnica: "quando X, eu faço Y", ligada (ou não) a uma situação. */
@Schema({ collection: 'techniques', timestamps: true })
export class Technique extends Document {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: TECHNIQUE_LIMITS.when })
  when!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: TECHNIQUE_LIMITS.then })
  action!: string;

  @Prop({ type: MongooseSchema.Types.Mixed, default: null })
  context!: PatternContext | null;

  /** O padrão de onde ela nasceu. */
  @Prop({ type: String })
  patternKey?: string;
}

export const TechniqueSchema = SchemaFactory.createForClass(Technique);
TechniqueSchema.index({ userId: 1, createdAt: -1 });
// dois toques no mesmo padrão não criam duas técnicas
TechniqueSchema.index(
  { userId: 1, patternKey: 1 },
  { unique: true, partialFilterExpression: { patternKey: { $type: 'string' } } },
);
