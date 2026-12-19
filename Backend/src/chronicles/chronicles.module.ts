import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AIModule } from '../ai/ai.module';
import { GamificationModule } from '../gamification/gamification.module';
import { RpgModule } from '../rpg/rpg.module';
import { SettingsModule } from '../settings/settings.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { ProjectStoreModule } from '../projects/repositories/project-store.module';
import { ChroniclesController } from './chronicles.controller';
import { ChroniclesService } from './chronicles.service';
import { ChroniclesEventsListener } from './listeners/chronicles-events.listener';
import { ChronicleEntry, ChronicleEntrySchema } from './schemas/chronicle-entry.schema';

@Module({
  imports: [
    AIModule,
    GamificationModule,
    RpgModule,
    SettingsModule,
    TaskStoreModule,
    ProjectStoreModule,
    MongooseModule.forFeature([{ name: ChronicleEntry.name, schema: ChronicleEntrySchema }]),
  ],
  controllers: [ChroniclesController],
  providers: [ChroniclesService, ChroniclesEventsListener],
  exports: [ChroniclesService],
})
export class ChroniclesModule {}
