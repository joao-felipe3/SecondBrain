import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AgentRun, AgentRunDocument } from './agent-run.schema';
import { AgentRunData, isOpenStatus } from './agent.types';

/** Onde as execuções ficam guardadas. A classe abstrata deixa o orquestrador testável sem banco. */
export abstract class AgentRunStore {
  /** Cria a execução; falha com conflito se o projeto já tem uma aberta. */
  abstract create(run: Omit<AgentRunData, 'id'>): Promise<AgentRunData>;
  abstract get(id: string): Promise<AgentRunData | null>;
  abstract findOpen(projectId: string): Promise<AgentRunData | null>;
  abstract save(run: AgentRunData): Promise<void>;
  /** No boot: o que estava rodando não está mais. Devolve quantas viraram `interrupted`. */
  abstract interruptRunning(): Promise<number>;
}

const CONFLICT =
  'Este projeto já tem uma execução do agente em aberto. Aprove, continue ou descarte antes de começar outra.';

@Injectable()
export class MongooseAgentRunStore extends AgentRunStore {
  constructor(@InjectModel(AgentRun.name) private readonly model: Model<AgentRunDocument>) {
    super();
  }

  async create(run: Omit<AgentRunData, 'id'>): Promise<AgentRunData> {
    try {
      const doc = await this.model.create({
        ...run,
        projectId: new Types.ObjectId(run.projectId),
        open: isOpenStatus(run.status),
      });
      return this.toData(doc.toObject() as unknown as Record<string, unknown>);
    } catch (error) {
      if ((error as { code?: number }).code === 11000) throw new ConflictException(CONFLICT);
      throw error;
    }
  }

  async get(id: string): Promise<AgentRunData | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const doc = await this.model.findById(id).lean();
    return doc ? this.toData(doc as unknown as Record<string, unknown>) : null;
  }

  async findOpen(projectId: string): Promise<AgentRunData | null> {
    const doc = await this.model
      .findOne({ projectId: new Types.ObjectId(projectId), open: true })
      .lean();
    return doc ? this.toData(doc as unknown as Record<string, unknown>) : null;
  }

  async save(run: AgentRunData): Promise<void> {
    await this.model.updateOne(
      { _id: run.id },
      {
        $set: {
          status: run.status,
          open: isOpenStatus(run.status),
          steps: run.steps,
          draft: run.draft,
          applied: run.applied,
          spent: run.spent,
        },
      },
    );
  }

  async interruptRunning(): Promise<number> {
    const result = await this.model.updateMany(
      { status: 'running' },
      { $set: { status: 'interrupted' } },
    );
    return result.modifiedCount;
  }

  private toData(doc: Record<string, unknown>): AgentRunData {
    return {
      id: String(doc._id),
      projectId: String(doc.projectId),
      status: doc.status as AgentRunData['status'],
      input: (doc.input as AgentRunData['input']) ?? {},
      steps: (doc.steps as AgentRunData['steps']) ?? [],
      draft: (doc.draft as AgentRunData['draft']) ?? {},
      applied: (doc.applied as string[] | undefined) ?? [],
      spent: (doc.spent as AgentRunData['spent']) ?? { calls: 0, searches: 0 },
      limits: doc.limits as AgentRunData['limits'],
      createdAt: doc.createdAt as Date | undefined,
    };
  }
}
