import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ChronicleEntry, ChronicleEntrySchema } from '../chronicles/schemas/chronicle-entry.schema';
import { ChronicleNotesService } from './chronicle-notes.service';
import { Note, NoteSchema } from './note.schema';
import { NotesController } from './notes.controller';
import { NotesService } from './notes.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Note.name, schema: NoteSchema },
      { name: ChronicleEntry.name, schema: ChronicleEntrySchema },
    ]),
  ],
  controllers: [NotesController],
  providers: [NotesService, ChronicleNotesService],
  exports: [NotesService],
})
export class NotesModule {}
