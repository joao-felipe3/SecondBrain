import { Schema, Types } from 'mongoose';

/** Quantos dias a tarefa apagada fica na lixeira. */
export const TRASH_DAYS = 30;

/** Uma dependência apagada junto com a tarefa, como estava no banco. */
export type TrashedLink = Record<string, unknown> & { taskId: string; dependsOnTaskId: string };

export interface TaskTrashDoc {
  /** O id da própria tarefa: apagar de novo troca o registro, e restaurar devolve o mesmo id. */
  _id: Types.ObjectId;
  /** A tarefa inteira, como estava no banco. */
  doc: Record<string, unknown>;
  links: TrashedLink[];
  deletedAt: Date;
}

/**
 * Lixeira das tarefas (Fase 17, item 43). Fica fora da coleção `tasks` de propósito: nenhuma tela, conta do jogo ou
 * consulta da IA precisa lembrar de pular as apagadas. O Mongo apaga sozinho o que passou do prazo.
 */
export const TaskTrashSchema = new Schema<TaskTrashDoc>(
  {
    doc: { type: Schema.Types.Mixed, required: true },
    links: { type: [Schema.Types.Mixed], default: [] } as never,
    deletedAt: { type: Date, required: true },
  },
  { collection: 'task_trash', versionKey: false, minimize: false },
);
TaskTrashSchema.index({ deletedAt: 1 }, { expireAfterSeconds: TRASH_DAYS * 24 * 60 * 60 });
