// O que entra na memória e como a busca ordena (Fase 16, itens 8 a 13). Regras puras.
import { createHash } from 'crypto';
import type { TaskRecord } from '../tasks/domain/task.types';

/** `gemini-embedding-2` devolve o vetor já normalizado, em qualquer tamanho. */
export const MEMORY_MODEL = { model: 'gemini-embedding-2', dimensions: 768 } as const;
/** Trocar o modelo, o tamanho ou o jeito de montar o texto muda isto, e tudo é preparado de novo (item 13). */
export const MEMORY_VERSION = `${MEMORY_MODEL.model}:${MEMORY_MODEL.dimensions}:1`;

export const MEMORY_TUNING = {
  textMax: 1500,
  /** Quantas lembranças vão para a IA, e quanto de cada uma: poucas e curtas, da melhor para a pior (item 12). */
  shown: 4,
  shownChars: 600,
  /** Quantas de cada busca, por palavras e por sentido, disputam essas vagas. */
  candidates: 12,
  sameProject: 1.25,
  halfLifeDays: 180,
  /** Uma lembrança antiga perde no máximo esta parte da nota. */
  agePenalty: 0.3,
} as const;

export const MEMORY_KINDS = ['task', 'dump', 'note'] as const;
export type MemoryKind = (typeof MEMORY_KINDS)[number];

export interface MemoryDraft {
  kind: MemoryKind;
  sourceId: string;
  title: string;
  text: string;
  projectId: string | null;
  at: Date;
}

const DAY_MS = 86_400_000;
const clip = (text: string, max: number) => text.trim().slice(0, max);

/** Hábito, manutenção e o que volta em alguns dias se repetem demais: encheriam a busca sem ensinar nada. */
export function taskDraft(task: TaskRecord): MemoryDraft | null {
  const repeats =
    task.isRecurringInstance ||
    Boolean(task.parentRecurringId) ||
    Boolean(task.recurringRule) ||
    task.repeat?.mode === 'after-done' ||
    task.kind === 'upkeep';
  if (!task.isConcluded || repeats || !task.name?.trim()) return null;
  const steps = (Array.isArray(task.checklist) ? task.checklist : [])
    .map((step) => (typeof step === 'string' ? step : step?.item))
    .filter(Boolean);
  const text = [
    task.description,
    task.definitionOfDone && `Pronto quando: ${task.definitionOfDone}`,
    task.successCriteria && `Critério: ${task.successCriteria}`,
    steps.length > 0 && `Passos: ${steps.join('; ')}`,
  ]
    .filter(Boolean)
    .join('\n');
  return {
    kind: 'task',
    sourceId: task.id,
    title: clip(task.name, 200),
    text: clip(text, MEMORY_TUNING.textMax),
    projectId: task.project ?? null,
    at: task.statusUpdatedAt ?? task.createdAt ?? new Date(),
  };
}

/**
 * A anotação que virou tarefa sai: a tarefa, quando concluída, já a representa. A que virou nota também: a nota passa
 * a responder por si (e, se virar particular, sai da memória, ADR-039).
 */
export function dumpDraft(item: {
  _id: unknown;
  text: string;
  convertedToType?: string | null;
  createdAt?: Date;
}): MemoryDraft | null {
  if (['task', 'note'].includes(item.convertedToType ?? '') || !item.text?.trim()) return null;
  return {
    kind: 'dump',
    sourceId: String(item._id),
    title: clip(item.text, 80),
    text: clip(item.text, MEMORY_TUNING.textMax),
    projectId: null,
    at: item.createdAt ?? new Date(0),
  };
}

export interface MemoryNoteSource {
  _id: unknown;
  title?: string;
  body?: string;
  isPrivate?: boolean;
  tags?: string[];
  projectId?: string | null;
  updatedAt?: Date;
  createdAt?: Date;
  deletedAt?: Date | null;
}

/**
 * Nota livre entra na memória só quando não é particular nem está na lixeira (Fase 17B, item 19, ADR-035 e ADR-039).
 * Sem título, usa a primeira linha com texto como rótulo.
 */
export function noteDraft(note: MemoryNoteSource): MemoryDraft | null {
  if (note.isPrivate || note.deletedAt) return null;
  const rawTitle = (note.title ?? '').trim();
  const rawBody = (note.body ?? '').trim();
  if (!rawTitle && !rawBody) return null;
  const firstLine =
    rawBody
      .split(/\r?\n/)
      .map((line) => line.replace(/^#+\s*|^- \[[ xX]\]\s*|^- \s*/, '').trim())
      .find(Boolean) ?? '';
  const title = clip(rawTitle || firstLine || rawBody, 200);
  const tags = (note.tags ?? []).map((tag) => tag.trim()).filter(Boolean);
  const text = [rawBody, tags.length > 0 && `Etiquetas: ${tags.join(', ')}`].filter(Boolean).join('\n');
  return {
    kind: 'note',
    sourceId: String(note._id),
    title,
    text: clip(text, MEMORY_TUNING.textMax),
    projectId: note.projectId ?? null,
    at: note.updatedAt ?? note.createdAt ?? new Date(0),
  };
}

export const hashOf = ({ title, text }: Pick<MemoryDraft, 'title' | 'text'>): string =>
  createHash('sha256').update(`${title}\n${text}`).digest('hex').slice(0, 32);

/** Formatos pedidos pelo modelo para uma busca: o do texto guardado e o da pergunta. */
export const documentInput = ({ title, text }: Pick<MemoryDraft, 'title' | 'text'>): string =>
  `title: ${title} | text: ${text || title}`;
export const queryInput = (question: string): string => `task: search result | query: ${question}`;

export const packVector = (values: readonly number[]): Buffer =>
  Buffer.from(Float32Array.from(values).buffer);

/** Semelhança entre a pergunta e um vetor guardado; os dois já vêm com tamanho 1. */
export function similarity(query: readonly number[], packed: Uint8Array): number {
  if (packed.byteLength !== query.length * 4) return -1;
  const view = new DataView(packed.buffer, packed.byteOffset, packed.byteLength);
  let sum = 0;
  for (let i = 0; i < query.length; i += 1) sum += query[i] * view.getFloat32(i * 4, true);
  return sum;
}

interface Rankable {
  kind?: MemoryKind;
  sourceId: string;
  title: string;
  projectId: string | null;
  at: Date;
}

/** Junta as duas listas pela posição em cada uma; o mesmo projeto e o que é recente ganham um pouco. */
export function mergeRankings<T extends Rankable>(
  lists: ReadonlyArray<readonly T[]>,
  { projectId, now, limit }: { projectId?: string; now: Date; limit: number },
): T[] {
  const scores = new Map<string, { row: T; score: number }>();
  for (const list of lists) {
    list.forEach((row, place) => {
      const key = row.kind ? `${row.kind}:${row.sourceId}` : row.sourceId;
      const entry = scores.get(key) ?? { row, score: 0 };
      entry.score += 1 / (60 + place);
      scores.set(key, entry);
    });
  }
  const seen = new Set<string>();
  return [...scores.values()]
    .map(({ row, score }) => {
      const days = Math.max(0, now.getTime() - row.at.getTime()) / DAY_MS;
      const fresh = 0.5 ** (days / MEMORY_TUNING.halfLifeDays);
      const age = 1 - MEMORY_TUNING.agePenalty * (1 - fresh);
      const same = projectId && row.projectId === projectId ? MEMORY_TUNING.sameProject : 1;
      return { row, score: score * age * same };
    })
    .sort((a, b) => b.score - a.score)
    .map(({ row }) => row)
    .filter(({ title }) => {
      const key = title.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
}
