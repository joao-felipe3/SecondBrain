import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { LightWeek, LightWeekSchema } from './schemas/light-week.schema';
import { LightWeekService } from './services/light-week.service';

/** À parte do MirrorModule para o Plano do dia usar a semana leve sem carregar o Espelho inteiro. */
@Module({
  imports: [MongooseModule.forFeature([{ name: LightWeek.name, schema: LightWeekSchema }])],
  providers: [LightWeekService],
  exports: [LightWeekService],
})
export class LightWeekModule {}
