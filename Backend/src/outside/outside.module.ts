import { Module } from '@nestjs/common';
import { AcademyModule } from '../academy/academy.module';
import { CognitiveModule } from '../cognitive/cognitive.module';
import { GamificationModule } from '../gamification/gamification.module';
import { LifeAreasModule } from '../life-areas/life-areas.module';
import { NotesModule } from '../notes/notes.module';
import { ProjectStoreModule } from '../projects/repositories/project-store.module';
import { ProjectsModule } from '../projects/projects.module';
import { RoutineModule } from '../routine/routine.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { TasksModule } from '../tasks/tasks.module';
import { AssistantService } from './assistant.service';
import { CaptureController } from './capture.controller';
import { McpController } from './mcp.controller';
import { McpService } from './mcp.service';
import { StudyAssistantService } from './study-assistant.service';

/** As entradas de fora do app (Fase 17B, Fatia 8, ADR-040). */
@Module({
  imports: [
    AcademyModule,
    CognitiveModule,
    GamificationModule,
    LifeAreasModule,
    NotesModule,
    ProjectStoreModule,
    ProjectsModule,
    RoutineModule,
    TaskStoreModule,
    TasksModule,
  ],
  controllers: [CaptureController, McpController],
  providers: [AssistantService, McpService, StudyAssistantService],
})
export class OutsideModule {}
