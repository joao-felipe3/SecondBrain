import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AppChange, type AppChangeSource } from './app-change.schema';

const SHOWN = 30;
const DAY_MS = 86_400_000;

export type NewChange = Pick<
  AppChange,
  'source' | 'key' | 'title' | 'reason' | 'version' | 'basis' | 'data'
>;

export interface AppChangeView {
  id: string;
  source: AppChangeSource;
  title: string;
  reason: string;
  at: string;
  undone: boolean;
  canUndo: boolean;
}

interface Undoer {
  /** Até quantos dias depois ainda faz sentido desfazer. */
  days: number;
  /** Lança se a pessoa já mudou aquilo de novo: desfazer nunca passa por cima dela. */
  undo: (userId: string, data: Record<string, unknown>, now: Date) => Promise<void>;
}

/**
 * O que o app mudou, por sugestão aceita ou regra ligada, e como voltar atrás (Fase 16, itens 7 e 27, ADR-033). Quem
 * muda registra aqui e ensina a desfazer com `register`; este serviço não conhece tarefas nem planos.
 */
@Injectable()
export class AppChangesService {
  private readonly undoers = new Map<AppChangeSource, Undoer>();

  constructor(@InjectModel(AppChange.name) private readonly model: Model<AppChange>) {}

  register(source: AppChangeSource, undoer: Undoer): void {
    this.undoers.set(source, undoer);
  }

  async record(userId: string, change: NewChange, at: Date = new Date()): Promise<void> {
    const { key, ...rest } = change;
    await this.model.updateOne(
      { userId: { $eq: userId }, key: { $eq: key } },
      { $set: { ...rest, at, undoneAt: null } },
      { upsert: true },
    );
  }

  async list(userId: string, now: Date = new Date()): Promise<AppChangeView[]> {
    const rows = await this.model
      .find({ userId: { $eq: userId } })
      .sort({ at: -1, _id: -1 })
      .limit(SHOWN)
      .lean();
    return rows.map((row) => ({
      id: String(row._id),
      source: row.source,
      title: row.title,
      reason: row.reason,
      at: row.at.toISOString(),
      undone: row.undoneAt !== null,
      canUndo: row.undoneAt === null && this.inTime(row, now),
    }));
  }

  /** A última mudança ainda de pé com esta chave. */
  async standing(userId: string, key: string) {
    return this.model.findOne({ userId: { $eq: userId }, key: { $eq: key }, undoneAt: null }).lean();
  }

  /** Marca antes de desfazer: dois toques não desfazem duas vezes. Se não der, a marca volta. */
  async undo(userId: string, id: string, now: Date = new Date()): Promise<void> {
    const mine = { _id: { $eq: id }, userId: { $eq: userId } };
    const row = await this.model.findOne(mine).lean();
    if (!row) throw new NotFoundException('Esta mudança não está mais na lista.');
    if (!this.inTime(row, now))
      throw new ConflictException('Esta mudança é antiga demais para desfazer.');
    const { modifiedCount } = await this.model.updateOne(
      { ...mine, undoneAt: null },
      { $set: { undoneAt: now } },
    );
    if (!modifiedCount) throw new ConflictException('Esta mudança já foi desfeita.');
    try {
      await this.undoers.get(row.source)!.undo(userId, row.data ?? {}, now);
    } catch (error) {
      await this.model.updateOne(mine, { $set: { undoneAt: null } });
      throw error;
    }
  }

  /** Desfeita por outro caminho, na tela de quem fez a mudança. */
  async markUndone(userId: string, key: string, now: Date = new Date()): Promise<void> {
    await this.model.updateOne(
      { userId: { $eq: userId }, key: { $eq: key }, undoneAt: null },
      { $set: { undoneAt: now } },
    );
  }

  private inTime({ source, at }: Pick<AppChange, 'source' | 'at'>, now: Date): boolean {
    const undoer = this.undoers.get(source);
    return undoer !== undefined && now.getTime() - at.getTime() < undoer.days * DAY_MS;
  }
}
