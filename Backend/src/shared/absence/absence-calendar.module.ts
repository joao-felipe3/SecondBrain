import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AbsenceCalendar } from './absence-calendar.service';
import { Absence, AbsenceSchema } from './absence.schema';

/** Os dias de ausência (Fase 17B, item 22). Global: jogo, hábitos, rotina, avisos e planos consultam. */
@Global()
@Module({
  imports: [MongooseModule.forFeature([{ name: Absence.name, schema: AbsenceSchema }])],
  providers: [AbsenceCalendar],
  exports: [AbsenceCalendar],
})
export class AbsenceCalendarModule {}
