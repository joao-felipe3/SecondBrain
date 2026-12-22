import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamificationModule } from '../gamification/gamification.module';
import { SettingsModule } from '../settings/settings.module';
import { AdventureController } from './adventure.controller';
import { AdventureEventsListener } from './listeners/adventure-events.listener';
import { AdventureState, AdventureStateSchema } from './schemas/adventure-state.schema';
import { AdventureService } from './services/adventure.service';

@Module({
  imports: [
    GamificationModule,
    SettingsModule,
    MongooseModule.forFeature([{ name: AdventureState.name, schema: AdventureStateSchema }]),
  ],
  controllers: [AdventureController],
  providers: [AdventureService, AdventureEventsListener],
  // a Quest de Recuperação (Fase 14) paga em ervas
  exports: [AdventureService],
})
export class AdventureModule {}
