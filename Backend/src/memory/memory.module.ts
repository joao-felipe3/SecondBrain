import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AIModule } from '../ai/ai.module';
import { BrainDumpItem, BrainDumpItemSchema } from '../cognitive/schemas/brain-dump-item.schema';
import { Note, NoteSchema } from '../notes/note.schema';
import { ProjectStoreModule } from '../projects/repositories/project-store.module';
import { JobsModule } from '../shared/jobs/jobs.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { MemoryController } from './memory.controller';
import { MemoryListener } from './memory.listener';
import { MemoryItem, MemoryItemSchema, MemoryState, MemoryStateSchema } from './memory.schema';
import { MemoryService } from './memory.service';

@Module({
  imports: [
    AIModule,
    JobsModule,
    ProjectStoreModule,
    TaskStoreModule,
    MongooseModule.forFeature([
      { name: MemoryItem.name, schema: MemoryItemSchema },
      { name: MemoryState.name, schema: MemoryStateSchema },
      { name: BrainDumpItem.name, schema: BrainDumpItemSchema },
      { name: Note.name, schema: NoteSchema },
    ]),
  ],
  controllers: [MemoryController],
  providers: [MemoryService, MemoryListener],
  exports: [MemoryService],
})
export class MemoryModule {}
