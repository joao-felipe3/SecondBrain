import { Logger } from '@nestjs/common';
import type { Schema } from 'mongoose';
import { currentRequestContext } from './request-context';

/** De onde veio a mudança. Cada rótulo derruba as visões que dependem dele (`views.ts`). */
export type ChangeSource =
  | 'task'
  | 'task-dependency'
  | 'wave'
  | 'project'
  | 'game'
  | 'pomodoro'
  | 'rpg'
  | 'combat'
  | 'monitoring'
  | 'alert'
  | 'progress'
  | 'day-layout'
  | 'commitment'
  | 'absence'
  | 'week-priorities'
  | 'life-areas'
  | 'due-items'
  | 'notes'
  | 'wellbeing';

export interface DataChange {
  source: ChangeSource;
  /** Projeto mexido, quando a gravação diz (documento salvo, filtro por projeto). Só uma dica. */
  projectId?: string;
  userId?: string;
  /** A aba que gravou (cabeçalho `x-client-id`). */
  origin?: string;
}

type Listener = (change: DataChange) => void;

/**
 * Aviso de gravação nas coleções que alimentam as visões (Fase 7, Onda C). Fica na camada de persistência, e não
 * nos eventos de domínio, porque nem toda gravação publica evento: as ondas, por exemplo, são gravadas direto por dez
 * serviços. Um plugin no schema avisa de toda gravação feita pelo Mongoose, venha de onde vier.
 */
class ChangeFeed {
  private readonly logger = new Logger('ChangeFeed');
  private readonly listeners = new Set<Listener>();

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify(change: DataChange): void {
    for (const listener of this.listeners) {
      try {
        listener(change);
      } catch (error) {
        // quem ouve não derruba a gravação que já aconteceu
        this.logger.error('ouvinte falhou', error instanceof Error ? error.stack : String(error));
      }
    }
  }
}

export const dataChanges = new ChangeFeed();

const idText = (value: unknown): string | undefined => {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'string') return value || undefined;
  if (typeof value === 'object' && 'toHexString' in value) {
    return (value as { toHexString(): string }).toHexString();
  }
  return undefined;
};

/** O projeto de um documento ou filtro (`project` nas tarefas e no próprio projeto, `projectId` no resto). */
function projectOf(source: ChangeSource, record: Record<string, unknown> | null | undefined) {
  if (!record) return undefined;
  if (source === 'project') return idText(record._id);
  return idText(record.project) ?? idText(record.projectId);
}

function userOf(record: Record<string, unknown> | null | undefined) {
  return typeof record?.userId === 'string' ? record.userId : undefined;
}

/** Resultado de update/delete que não mexeu em nada não avisa (evita ida e volta à toa com as abas abertas). */
function changedSomething(result: unknown): boolean {
  if (!result || typeof result !== 'object') return result !== null;
  const r = result as Record<string, unknown>;
  const counts = ['modifiedCount', 'upsertedCount', 'deletedCount', 'insertedCount', 'nModified'];
  const known = counts.filter((key) => typeof r[key] === 'number');
  if (!known.length) return true;
  return known.some((key) => (r[key] as number) > 0);
}

const QUERY_WRITES = [
  'updateOne',
  'updateMany',
  'replaceOne',
  'deleteOne',
  'deleteMany',
  'findOneAndUpdate',
  'findOneAndReplace',
  'findOneAndDelete',
] as const;

/** Plugin do schema: avisa o `dataChanges` depois de cada gravação feita pelo Mongoose. */
export function trackChanges(source: ChangeSource) {
  return (schema: Schema): void => {
    const emit = (record?: Record<string, unknown> | null) =>
      dataChanges.notify({
        source,
        projectId: projectOf(source, record),
        userId: userOf(record),
        origin: currentRequestContext().clientId,
      });

    schema.post('save', function (doc: Record<string, unknown>) {
      emit(doc);
    });
    schema.post('deleteOne', { document: true, query: false }, function (doc: Record<string, unknown>) {
      emit(doc);
    });
    for (const op of QUERY_WRITES) {
      schema.post(op, { document: false, query: true }, function (this: unknown, result: unknown) {
        if (!changedSomething(result)) return;
        const query = this as { getFilter?: () => Record<string, unknown> };
        const fromResult =
          result && typeof result === 'object' && !('acknowledged' in result)
            ? (result as Record<string, unknown>)
            : null;
        emit(fromResult ?? query.getFilter?.() ?? null);
      });
    }
    schema.post('insertMany', function (docs: unknown) {
      const list = Array.isArray(docs) ? (docs as Record<string, unknown>[]) : [];
      if (!list.length) return;
      const projects = new Set(list.map((doc) => projectOf(source, doc)));
      emit(projects.size === 1 ? list[0] : null);
    });
    schema.post('bulkWrite', function (result: unknown) {
      if (changedSomething(result)) emit(null);
    });
  };
}
