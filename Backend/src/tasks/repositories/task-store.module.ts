import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TaskSchema } from '../schemas/task.schema';
import { TaskTrashSchema } from '../schemas/task-trash.schema';
import { MongooseTaskRepository } from './mongoose-task.repository';
import { TaskRepository } from './task.repository';

/**
 * Dono da coleção `tasks` (Fase 7, item 6 e B-02): é o único módulo que registra o Model, e quem precisa de tarefa
 * importa este módulo e recebe o `TaskRepository`. Não depende de nenhum outro módulo, então não cria ciclo.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: 'Task', schema: TaskSchema },
      { name: 'TaskTrash', schema: TaskTrashSchema },
    ]),
  ],
  providers: [{ provide: TaskRepository, useClass: MongooseTaskRepository }],
  exports: [TaskRepository],
})
export class TaskStoreModule {}
