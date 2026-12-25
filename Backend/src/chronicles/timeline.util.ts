import type { MemoryFacts } from './milestone-memory';
import { workMemory } from './milestone-memory';
import type { ChronicleEntry } from './schemas/chronicle-entry.schema';

/** O que a pessoa escolhe ver no Salão de Crônicas; sem filtro vem tudo. */
export const TIMELINE_FILTERS = ['task', 'note', 'memory'] as const;
export type TimelineFilter = (typeof TIMELINE_FILTERS)[number];

export const asTimelineFilter = (value: unknown): TimelineFilter | null =>
  TIMELINE_FILTERS.find((filter) => filter === value) ?? null;

export interface TimelineItem {
  id: string;
  kind: 'task' | 'note' | 'memory' | 'bard' | 'mentor' | 'relic';
  title: string;
  body: string | null;
  project: string | null;
  /** Escrito por IA: a tela avisa. */
  ai: boolean;
  occurredAt: string;
}

/** Com o jogo desligado ficam a nota da pessoa e o fim dos projetos; o Mestre e as regiões da aventura, não. */
const NOTE = { kind: 'mentor-note', 'metadata.brainDumpId': { $exists: true } };
const PROJECT_END = { kind: 'epilogue', 'metadata.region': { $exists: false } };
const MEMORY = { kind: 'milestone' };
const VICTORY = { kind: 'victory' };

/** Os registros que entram na linha do tempo, conforme o filtro e a chave do jogo. */
export function entryQuery(
  filter: TimelineFilter | null,
  game: boolean,
): { $or: Array<Record<string, unknown>> } {
  const notes = game ? { kind: 'mentor-note' } : NOTE;
  const memories = [MEMORY, game ? { kind: 'epilogue' } : PROJECT_END];
  if (filter === 'task') return { $or: [VICTORY] };
  if (filter === 'note') return { $or: [notes] };
  if (filter === 'memory') return { $or: memories };
  const onlyGame = game ? [{ kind: 'bard-weekly' }, { kind: 'relic' }] : [];
  return { $or: [VICTORY, notes, ...memories, ...onlyGame] };
}

/** Uma nota curta cabe no título; a longa vai para o corpo. */
const SHORT_NOTE = 90;

const KIND: Record<ChronicleEntry['kind'], TimelineItem['kind']> = {
  victory: 'task',
  epilogue: 'memory',
  relic: 'relic',
  'bard-weekly': 'bard',
  'mentor-note': 'mentor',
  milestone: 'memory',
};

/** Como um registro aparece. Com o jogo desligado, o texto não fala de nível, missão nem epílogo. */
export function entryItem(entry: ChronicleEntry, project: string | null, game: boolean): TimelineItem {
  const meta = entry.metadata ?? {};
  const item: TimelineItem = {
    id: String(entry._id),
    kind: KIND[entry.kind],
    title: entry.title,
    body: entry.body,
    project: null,
    ai: entry.generationSource === 'ai',
    occurredAt: new Date(entry.createdAt ?? 0).toISOString(),
  };
  if (entry.kind === 'victory') {
    const name = typeof meta.taskName === 'string' ? meta.taskName : '';
    return { ...item, title: name || entry.title.replace(/^Vitória: /, ''), body: null, project };
  }
  if (entry.kind === 'mentor-note' && meta.brainDumpId) {
    const short = entry.body.length <= SHORT_NOTE;
    return {
      ...item,
      kind: 'note',
      title: short ? entry.body : 'Sua nota',
      body: short ? null : entry.body,
      project,
    };
  }
  if (game) return item;
  if (entry.kind === 'milestone') return { ...item, ...workMemory(meta as unknown as MemoryFacts) };
  if (entry.kind === 'epilogue') {
    const name = project ?? entry.title.replace(/^[^:]*: /, '');
    // sem uma nota da pessoa, o corpo é a frase pronta do jogo
    const own = entry.body.startsWith('O projeto "') && entry.body.endsWith('com honra na guilda.');
    return { ...item, title: `Projeto concluído: ${name}`, body: own ? null : entry.body };
  }
  return item;
}
