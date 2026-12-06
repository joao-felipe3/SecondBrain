import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProjectSchema } from '../schemas/project.schema';
import { MongooseProjectRepository } from './mongoose-project.repository';
import { ProjectRepository } from './project.repository';

/**
 * Dono da coleção `projects` (Fase 7, item 6 e B-02): é o único módulo que registra o Model, e quem precisa de
 * projeto importa este módulo e recebe o `ProjectRepository`. Não depende de nenhum outro módulo.
 */
@Module({
  imports: [MongooseModule.forFeature([{ name: 'Project', schema: ProjectSchema }])],
  providers: [{ provide: ProjectRepository, useClass: MongooseProjectRepository }],
  exports: [ProjectRepository],
})
export class ProjectStoreModule {}
