import { Schema, Document, Types } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';

export interface TaskAlertDocument extends Document {
  userId?: Types.ObjectId | string;
  task?: Types.ObjectId;
  project?: Types.ObjectId;
  type: 'warning' | 'error' | 'info';
  /** Assunto do alerta que só existe uma vez por tarefa (ex.: desvio de tempo). */
  kind?: 'deviation';
  message: string;
  recommendation?: string;
  createdAt?: Date;
  isRead?: boolean;
}

export const TaskAlertSchema = new Schema<TaskAlertDocument>({
  userId: { type: Schema.Types.Mixed },
  task: { type: Schema.Types.ObjectId, ref: 'Task' },
  project: { type: Schema.Types.ObjectId, ref: 'Project' },
  type: {
    type: String,
    enum: ['warning', 'error', 'info'],
    default: 'warning',
  },
  kind: { type: String, enum: ['deviation'] },
  message: { type: String, required: true },
  recommendation: { type: String },
  createdAt: { type: Date, default: Date.now },
  isRead: { type: Boolean, default: false },
});

TaskAlertSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
TaskAlertSchema.index({ task: 1, createdAt: -1 });
// dois pomodoros gravados juntos não criam dois alertas do mesmo assunto
TaskAlertSchema.index(
  { task: 1, kind: 1 },
  { unique: true, partialFilterExpression: { kind: { $exists: true } } },
);
TaskAlertSchema.plugin(trackChanges('alert'));
