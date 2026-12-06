import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProjectsModule } from '../projects/projects.module';
import { TasksModule } from '../tasks/tasks.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { RTMController } from './rtm.controller';
import { Requirement, RequirementSchema } from './schemas/requirement.schema';
import {
  RTMAiService,
  RTMCrudService,
  RTMJourneyService,
  RTMScopeService,
  RTMService,
  RTMValidationService,
  RTMWorkflowService,
} from './services';

/**
 * Rastreabilidade da jornada (RTM), quarto contexto da Fase 7 (B-02). Dona só da coleção `Requirement`; lê as tarefas
 * pelo `TaskRepository` e pelo `TaskQueryService`, e a WBS, as ondas e o progresso pelo que o `ProjectsModule`
 * exporta (as coleções continuam registradas só no módulo dono). Nenhum outro módulo depende deste.
 */
@Module({
  imports: [
    MongooseModule.forFeature([{ name: Requirement.name, schema: RequirementSchema }]),
    TasksModule,
    TaskStoreModule,
    ProjectsModule,
  ],
  controllers: [RTMController],
  providers: [
    RTMService,
    RTMWorkflowService,
    RTMCrudService,
    RTMAiService,
    RTMJourneyService,
    RTMValidationService,
    RTMScopeService,
  ],
  exports: [RTMService],
})
export class TraceabilityModule {}
