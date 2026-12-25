import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { NotesModule } from '../notes/notes.module';
import { ProjectStoreModule } from '../projects/repositories/project-store.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { LifeAreasController } from './life-areas.controller';
import { LifeAreas, LifeAreasSchema } from './life-areas.schema';
import { LifeAreasService } from './life-areas.service';

@Module({
  imports: [
    NotesModule,
    ProjectStoreModule,
    TaskStoreModule,
    MongooseModule.forFeature([{ name: LifeAreas.name, schema: LifeAreasSchema }]),
  ],
  controllers: [LifeAreasController],
  providers: [LifeAreasService],
  exports: [LifeAreasService],
})
export class LifeAreasModule {}
