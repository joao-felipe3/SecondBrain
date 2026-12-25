import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AIModule } from '../ai/ai.module';
import { GamificationModule } from '../gamification/gamification.module';
import { PomodoroModule } from '../pomodoro/pomodoro.module';
import { RpgModule } from '../rpg/rpg.module';
import { SettingsModule } from '../settings/settings.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { ProjectStoreModule } from '../projects/repositories/project-store.module';
import { BardSongService } from './bard-song.service';
import { ChroniclesController } from './chronicles.controller';
import { ChroniclesService } from './chronicles.service';
import { ChroniclesEventsListener } from './listeners/chronicles-events.listener';
import { MentorService } from './mentor.service';
import { BardSong, BardSongSchema } from './schemas/bard-song.schema';
import { ChronicleEntry, ChronicleEntrySchema } from './schemas/chronicle-entry.schema';
import { TimelineService } from './timeline.service';

@Module({
  imports: [
    AIModule,
    GamificationModule,
    RpgModule,
    SettingsModule,
    // o Mestre lê as sessões de foco e as tarefas da semana (só leitura)
    PomodoroModule,
    TaskStoreModule,
    ProjectStoreModule,
    MongooseModule.forFeature([
      { name: ChronicleEntry.name, schema: ChronicleEntrySchema },
      { name: BardSong.name, schema: BardSongSchema },
    ]),
  ],
  controllers: [ChroniclesController],
  providers: [
    ChroniclesService,
    ChroniclesEventsListener,
    BardSongService,
    MentorService,
    TimelineService,
  ],
  exports: [ChroniclesService],
})
export class ChroniclesModule {}
