import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { WellbeingController } from './wellbeing.controller';
import {
  WellbeingEntry,
  WellbeingEntrySchema,
  WellbeingSettings,
  WellbeingSettingsSchema,
} from './wellbeing.schema';
import { WellbeingService } from './wellbeing.service';

/** Peso, exercício e energia registrados à mão. Não exporta nada: nenhum outro módulo lê dado de saúde daqui. */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: WellbeingEntry.name, schema: WellbeingEntrySchema },
      { name: WellbeingSettings.name, schema: WellbeingSettingsSchema },
    ]),
  ],
  controllers: [WellbeingController],
  providers: [WellbeingService],
})
export class WellbeingModule {}
