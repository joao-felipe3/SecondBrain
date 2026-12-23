import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamificationModule } from '../gamification/gamification.module';
import { JournalModule } from '../journal/journal.module';
import { SettingsModule } from '../settings/settings.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { MirrorController } from './mirror.controller';
import { Debrief, DebriefSchema } from './schemas/debrief.schema';
import { DebriefService } from './services/debrief.service';

/** Espelho Metacognitivo (Fase 15B): a conversa curta ao terminar e o que se aprende com ela. */
@Module({
  imports: [
    GamificationModule,
    JournalModule,
    SettingsModule,
    TaskStoreModule,
    MongooseModule.forFeature([{ name: Debrief.name, schema: DebriefSchema }]),
  ],
  controllers: [MirrorController],
  providers: [DebriefService],
})
export class MirrorModule {}
