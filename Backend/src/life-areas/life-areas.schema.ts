import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { trackChanges } from '../shared/live/change-feed';

export const MAX_AREA_NAME = 30;

@Schema()
export class LifeArea {
  _id!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: MAX_AREA_NAME })
  name!: string;
}

/** As áreas da vida (Fase 17B, item 8): uma lista curta por pessoa. Projetos e hábitos guardam o id da área. */
@Schema({ collection: 'life_areas', timestamps: true })
export class LifeAreas {
  @Prop({ required: true, unique: true })
  userId!: string;

  @Prop({ type: [SchemaFactory.createForClass(LifeArea)], default: [] })
  items!: LifeArea[];
}

export const LifeAreasSchema = SchemaFactory.createForClass(LifeAreas);
LifeAreasSchema.plugin(trackChanges('life-areas'));
