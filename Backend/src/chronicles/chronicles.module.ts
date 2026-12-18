import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AIModule } from '../ai/ai.module';
import { GamificationModule } from '../gamification/gamification.module';
import { RpgModule } from '../rpg/rpg.module';
import { SettingsModule } from '../settings/settings.module';
import { BardSongService } from './bard-song.service';
import { ChroniclesController } from './chronicles.controller';
import { ChroniclesService } from './chronicles.service';
import { ChroniclesEventsListener } from './listeners/chronicles-events.listener';
import { BardSong, BardSongSchema } from './schemas/bard-song.schema';
import { ChronicleEntry, ChronicleEntrySchema } from './schemas/chronicle-entry.schema';

@Module({
  imports: [
    AIModule,
    GamificationModule,
    RpgModule,
    SettingsModule,
    MongooseModule.forFeature([
      { name: ChronicleEntry.name, schema: ChronicleEntrySchema },
      { name: BardSong.name, schema: BardSongSchema },
    ]),
  ],
  controllers: [ChroniclesController],
  providers: [ChroniclesService, ChroniclesEventsListener, BardSongService],
  exports: [ChroniclesService],
})
export class ChroniclesModule {}
