import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types, QueryFilter } from 'mongoose';
import { TaskAlertDocument } from '../../schemas/task-alert.schema';

export interface CreateAlertInput {
  userId?: string | Types.ObjectId;
  taskId?: string | Types.ObjectId;
  projectId?: string | Types.ObjectId;
  type: 'warning' | 'error' | 'info';
  message: string;
  recommendation?: string;
}

@Injectable()
export class AlertsService {
  constructor(
    @InjectModel('TaskAlert')
    private readonly alertModel: Model<TaskAlertDocument>,
  ) {}

  // ===========================================================================
  // 1. Alert Lifecycle Operations
  // ===========================================================================

  async createAlert(input: CreateAlertInput): Promise<TaskAlertDocument> {
    const payload = {
      userId: input.userId,
      task: input.taskId ? new Types.ObjectId(input.taskId.toString()) : undefined,
      project: input.projectId ? new Types.ObjectId(input.projectId.toString()) : undefined,
      type: input.type,
      message: input.message,
      recommendation: input.recommendation,
      createdAt: new Date(),
      isRead: false,
    };

    return this.alertModel.create(payload);
  }

  /** Cria o alerta só se a mesma tarefa ainda não tem um igual desde `since` (idempotente por dia). */
  async createUnique(input: CreateAlertInput, since: Date): Promise<TaskAlertDocument | null> {
    if (input.taskId) {
      const existing = await this.alertModel
        .findOne({
          task: new Types.ObjectId(input.taskId.toString()),
          message: input.message,
          createdAt: { $gte: since },
        })
        .exec();
      if (existing) return null;
    }
    return this.createAlert(input);
  }

  /**
   * Um alerta por assunto em cada tarefa: o primeiro cria, os seguintes só atualizam o texto. Quem já leu não recebe o
   * mesmo aviso de novo a cada pomodoro.
   */
  async upsertForTask(
    input: CreateAlertInput & { taskId: string; kind: 'deviation' },
  ): Promise<TaskAlertDocument> {
    return this.alertModel
      .findOneAndUpdate(
        { task: new Types.ObjectId(input.taskId), kind: input.kind },
        {
          $set: { type: input.type, message: input.message, recommendation: input.recommendation },
          $setOnInsert: {
            ...(input.projectId ? { project: new Types.ObjectId(input.projectId.toString()) } : {}),
            createdAt: new Date(),
            isRead: false,
          },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .orFail()
      .exec();
  }

  async listAlerts(options?: {
    userId?: string;
    unreadOnly?: boolean;
    projectId?: string;
    limit?: number;
  }): Promise<TaskAlertDocument[]> {
    const query: QueryFilter<TaskAlertDocument> = {};

    if (options?.userId) query.userId = String(options.userId);

    if (options?.projectId) query.project = String(options.projectId);

    if (options?.unreadOnly) query.isRead = false;

    const limit = Number.isFinite(options?.limit) ? Number(options?.limit) : 50;

    const alerts = await this.alertModel
      .find(query)
      .sort({ createdAt: -1 })
      .limit(limit)
      .hint({ userId: 1, isRead: 1, createdAt: -1 })
      .exec();

    return alerts;
  }

  async markRead(id: string, userId?: string): Promise<TaskAlertDocument | null> {
    const query: QueryFilter<TaskAlertDocument> = { _id: String(id) };
    if (userId) {
      query.userId = String(userId);
    }

    return this.alertModel.findOneAndUpdate(query, { isRead: true }, { returnDocument: 'after' }).exec();
  }
}
