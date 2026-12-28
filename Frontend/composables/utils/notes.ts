// As notas (Fase 17B, ADR-039), sem Vue. O texto é puro, com marcas simples: `- [ ] item`, `- item`, `# título`,
// `**negrito**`. A tela monta os elementos a partir daqui e nunca trata o texto como HTML.
import { normalizeText } from './search';

export interface Note {
  id: string;
  title: string;
  body: string;
  isPrivate: boolean;
  areaId: string | null;
  /** Faltam na lista guardada no aparelho por uma versão antiga do app. */
  tags?: string[];
  pinned?: boolean;
  /** 0: ainda não chegou ao servidor. */
  version: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export const NOTE_LIMITS = { title: 200, body: 50_000, tags: 10, tag: 30 } as const;
export const NOTE_TRASH_DAYS = 30;

export interface NoteSpan {
  text: string;
  bold?: boolean;
  /** Só `http` e `https`: nenhum outro endereço vira link. */
  href?: string;
}
export interface NoteLine {
  kind: 'heading' | 'check' | 'item' | 'text' | 'blank';
  /** A linha no texto, para marcar um item sem mexer no resto. */
  line: number;
  spans: NoteSpan[];
  done: boolean;
}

// marca, "x", fim da marca, texto. Aceita também `[ ] item`, sem o traço, como outros apps exportam
const CHECK = /^(\s*(?:[-*•]\s+)?\[)([ xv]?)(\]\s+)(.*)$/i;
const ITEM = /^(\s*[-*•]\s+)(.*)$/;
const HEADING = /^#{1,3}\s+(.*)$/;
const MARKS = /(\*\*[^*]+\*\*|https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]])/;

function spansOf(text: string): NoteSpan[] {
  return text
    .split(MARKS)
    .filter(Boolean)
    .map((part) => {
      if (/^\*\*[^*]+\*\*$/.test(part)) return { text: part.slice(2, -2), bold: true };
      return /^https?:\/\//.test(part) ? { text: part, href: part } : { text: part };
    });
}

export function readNote(body: string): NoteLine[] {
  return body.split('\n').map((raw, line): NoteLine => {
    const base = { line, done: false };
    if (!raw.trim()) return { ...base, kind: 'blank', spans: [] };
    const check = CHECK.exec(raw);
    if (check)
      return { ...base, kind: 'check', spans: spansOf(check[4]!), done: Boolean(check[2]!.trim()) };
    const heading = HEADING.exec(raw);
    if (heading) return { ...base, kind: 'heading', spans: spansOf(heading[1]!) };
    const item = ITEM.exec(raw);
    if (item) return { ...base, kind: 'item', spans: spansOf(item[2]!) };
    return { ...base, kind: 'text', spans: spansOf(raw) };
  });
}

const plain = ({ spans }: NoteLine) =>
  spans
    .map(({ text }) => text)
    .join('')
    .trim();

const previewMark = ({ kind, done }: NoteLine) => {
  if (kind === 'check') return done ? '☑ ' : '☐ ';
  return kind === 'item' ? '• ' : '';
};

/** O que aparece na lista: sem título, vale a primeira linha escrita. */
export function noteSummary({ title, body }: Pick<Note, 'title' | 'body'>) {
  const lines = readNote(body);
  const checks = lines.filter(({ kind }) => kind === 'check');
  const texts = lines.filter((line) => plain(line));
  const first = title.trim() ? undefined : texts.shift();
  const name = title.trim() || (first && plain(first)) || 'Nota vazia';
  return {
    name: name.length > 90 ? `${name.slice(0, 90).trimEnd()}…` : name,
    preview: texts
      .map((line) => previewMark(line) + plain(line))
      .join('\n')
      .slice(0, 240),
    /** "2 de 5", só quando há itens de marcar. */
    checks: checks.length ? `${checks.filter(({ done }) => done).length} de ${checks.length}` : '',
  };
}

export const isBlankNote = ({ title, body }: Pick<Note, 'title' | 'body'>) =>
  !title.trim() && !body.trim();

/** Todas as palavras, no título ou no texto, sem ligar para acento nem maiúscula. */
export function searchNotes(notes: readonly Note[], query: string): Note[] {
  const words = normalizeText(query).split(' ').filter(Boolean);
  if (!words.length) return [...notes];
  return notes.filter(({ title, body, tags = [] }) => {
    const text = normalizeText(`${title} ${body} ${tags.join(' ')}`);
    return words.every((word) => text.includes(word));
  });
}

/** As fixadas no alto; no resto, a ordem que veio (a mexida por último primeiro). */
export const pinnedFirst = (notes: readonly Note[]): Note[] =>
  [...notes].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

const tagKey = (tag: string) => normalizeText(tag);

/** As etiquetas em uso, uma de cada ("Casa" e "casa" são a mesma), em ordem alfabética. */
export function allTags(notes: readonly Note[]): string[] {
  const byKey = new Map<string, string>();
  for (const { tags = [] } of notes) for (const tag of tags) byKey.set(tagKey(tag), tag);
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export const hasTag = ({ tags = [] }: Note, tag: string): boolean =>
  tags.some((own) => tagKey(own) === tagKey(tag));

/** A lista com mais uma etiqueta; devolve a mesma se ela está vazia, repetida ou não cabe. */
export function addTag(tags: string[], raw: string): string[] {
  const tag = raw.replace(/\s+/g, ' ').trim().slice(0, NOTE_LIMITS.tag);
  if (!tag || tags.length >= NOTE_LIMITS.tags) return tags;
  return tags.some((own) => tagKey(own) === tagKey(tag)) ? tags : [...tags, tag];
}

export function toggleCheck(body: string, line: number): string {
  const lines = body.split('\n');
  const found = CHECK.exec(lines[line] ?? '');
  if (!found) return body;
  lines[line] = `${found[1]}${found[2]!.trim() ? ' ' : 'x'}${found[3]}${found[4]}`;
  return lines.join('\n');
}

/** Mais um item, logo depois do último da lista. */
export function addCheck(body: string, item: string): string {
  const lines = body ? body.split('\n') : [];
  const last = lines.reduce((found, line, i) => (CHECK.test(line) ? i : found), -1);
  lines.splice(last < 0 ? lines.length : last + 1, 0, `- [ ] ${item.trim()}`);
  return lines.join('\n');
}

/** Uma troca no campo de escrever: `text` entra no lugar do trecho, e o cursor vai para `caret`. */
export interface NoteEdit {
  start: number;
  end: number;
  text: string;
  caret: number;
}

const lineStart = (body: string, at: number) => (at > 0 ? body.lastIndexOf('\n', at - 1) + 1 : 0);
const lineEnd = (body: string, at: number) => {
  const next = body.indexOf('\n', at);
  return next < 0 ? body.length : next;
};

/** Enter numa lista abre o próximo item; num item vazio, acaba a lista. Fora de lista, `null`. */
export function continueList(body: string, caret: number): NoteEdit | null {
  const start = lineStart(body, caret);
  const end = lineEnd(body, caret);
  const line = body.slice(start, end);
  const check = CHECK.exec(line);
  const item = check ? null : ITEM.exec(line);
  if (!check && !item) return null;
  const text = check ? check[4]! : item![2]!;
  // antes do texto do item, Enter só abre uma linha
  if (caret - start < line.length - text.length) return null;
  if (!text.trim()) return { start, end, text: '', caret: start };
  const mark = check ? `${check[1]} ${check[3]}` : item![1]!;
  return { start: caret, end: caret, text: `\n${mark}`, caret: caret + mark.length + 1 };
}

const PREFIX = { check: '- [ ] ', item: '- ', heading: '# ' } as const;
export type LineMark = keyof typeof PREFIX;

/** Põe a marca em todas as linhas escolhidas; se todas já a têm, tira. */
export function markLines(body: string, from: number, to: number, mark: LineMark): NoteEdit {
  const start = lineStart(body, from);
  const end = lineEnd(body, to);
  const lines = body.slice(start, end).split('\n');
  const kinds = readNote(lines.join('\n')).map(({ kind }) => kind);
  const written = kinds.filter((kind) => kind !== 'blank');
  const remove = written.length > 0 && written.every((kind) => kind === mark);
  const text = lines
    .map((line, i) => {
      if (kinds[i] === 'blank' && lines.length > 1) return line;
      const bare = CHECK.exec(line)?.[4] ?? HEADING.exec(line)?.[1] ?? ITEM.exec(line)?.[2] ?? line;
      return remove ? bare : `${PREFIX[mark]}${bare.trimStart()}`;
    })
    .join('\n');
  return { start, end, text, caret: start + text.length };
}

export function boldText(body: string, start: number, end: number): NoteEdit {
  const picked = body.slice(start, end);
  return { start, end, text: `**${picked}**`, caret: start + picked.length + (picked ? 4 : 2) };
}

/** "hoje, 14:05", "24 de dez." ou "3 de mai. de 2025" */
export function noteDay(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (date.toDateString() === now.toDateString())
    return `hoje, ${date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  return date.toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
}

/** "some em 12 dias" */
export function trashText(deletedAt: string, now: Date = new Date()): string {
  const passed = (now.getTime() - Date.parse(deletedAt)) / 86_400_000;
  const days = Math.max(1, Math.ceil(NOTE_TRASH_DAYS - passed));
  return days === 1 ? 'some em 1 dia' : `some em ${days} dias`;
}
