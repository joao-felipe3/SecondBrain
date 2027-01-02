// As notas (Fase 17B, ADR-039), sem Vue. O texto é puro, com as marcas comuns do Markdown: títulos, listas (de marcar,
// com ponto ou número), citação, bloco de código, tabela, linha divisória, negrito, itálico, riscado, código e link.
// A tela monta os elementos a partir daqui e nunca trata o texto como HTML.
import { normalizeText } from './search';

/** Para onde a nota aponta. A área fica em `areaId`, porque é uma só. */
export interface NoteLink {
  kind: 'project' | 'task' | 'note' | 'track' | 'module';
  id: string;
}

export interface Note {
  id: string;
  title: string;
  body: string;
  isPrivate: boolean;
  areaId: string | null;
  /** Faltam na lista guardada no aparelho por uma versão antiga do app. */
  tags?: string[];
  pinned?: boolean;
  links?: NoteLink[];
  /** 0: ainda não chegou ao servidor. */
  version: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export const NOTE_LIMITS = { title: 200, body: 50_000, tags: 10, tag: 30, links: 20 } as const;
export const NOTE_TRASH_DAYS = 30;

export interface NoteSpan {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  code?: boolean;
  /** Só `http` e `https`: nenhum outro endereço vira link. */
  href?: string;
}
export interface NoteLine {
  kind:
    | 'heading'
    | 'check'
    | 'item'
    | 'number'
    | 'quote'
    | 'code'
    | 'fence'
    | 'table'
    | 'table-part'
    | 'rule'
    | 'text'
    | 'blank';
  /** Só na primeira linha da tabela: as linhas dela, com o cabeçalho na frente, cada célula já lida. */
  rows?: NoteSpan[][][];
  /** Título: de 1 a 6. */
  level?: number;
  /** Lista numerada: o número escrito. */
  marker?: string;
  /** Item de lista dentro de outro: quantos níveis para dentro. */
  depth?: number;
  /** A linha no texto, para marcar um item sem mexer no resto. */
  line: number;
  spans: NoteSpan[];
  done: boolean;
}

// marca, "x", fim da marca, texto. Aceita também `[ ] item`, sem o traço, como outros apps exportam
const CHECK = /^(\s*(?:[-*•]\s+)?\[)([ xv]?)(\]\s+)(.*)$/i;
const ITEM = /^(\s*[-*•]\s+)(.*)$/;
const NUMBER = /^(\s*(\d{1,9})[.)]\s+)(.*)$/;
const HEADING = /^(#{1,6})\s+(.*)$/;
const QUOTE = /^\s*>\s?(.*)$/;
const FENCE = /^\s*```/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
// a ordem importa: o código e o link vêm antes, para as marcas de dentro deles ficarem como estão
const MARKS = new RegExp(
  '(' +
    [
      '`[^`]+`',
      '\\[[^\\]]+\\]\\(https?://[^\\s()]+\\)',
      'https?://[^\\s<>"]*[^\\s<>".,;:!?)\\]]',
      '\\*\\*(?=\\S)(?:[^*]|\\*(?!\\*))+?\\*\\*',
      '~~(?=\\S)[^~]+~~',
      // itálico: a marca não pode estar no meio de uma palavra (`nome_do_arquivo`, `2*3*4`)
      '(?<![\\p{L}\\p{N}*])\\*(?![\\s*])[^*]*[^\\s*]\\*(?![\\p{L}\\p{N}*])',
      '(?<![\\p{L}\\p{N}_])_(?![\\s_])[^_]*[^\\s_]_(?![\\p{L}\\p{N}_])',
    ].join('|') +
    ')',
  'u',
);

type SpanStyle = Omit<NoteSpan, 'text'>;

function spansOf(text: string, style: SpanStyle = {}): NoteSpan[] {
  // com o grupo no `split`, as partes ímpares são as marcas
  return text.split(MARKS).flatMap((part, i): NoteSpan[] => {
    if (!part) return [];
    if (i % 2 === 0) return [{ ...style, text: part }];
    if (part.startsWith('`')) return [{ ...style, code: true, text: part.slice(1, -1) }];
    if (part.startsWith('[')) {
      const cut = part.indexOf('](');
      return spansOf(part.slice(1, cut), { ...style, href: part.slice(cut + 2, -1) });
    }
    if (part.startsWith('http')) return [{ ...style, href: style.href ?? part, text: part }];
    if (part.startsWith('**')) return spansOf(part.slice(2, -2), { ...style, bold: true });
    if (part.startsWith('~~')) return spansOf(part.slice(2, -2), { ...style, strike: true });
    return spansOf(part.slice(1, -1), { ...style, italic: true });
  });
}

/** Dois espaços (ou um tab) por nível, até três. */
const depthOf = (raw: string) => {
  const depth = Math.min(3, Math.floor(/^\s*/.exec(raw)![0].replace(/\t/g, '  ').length / 2));
  return depth ? { depth } : {};
};

function readLine(raw: string, line: number): NoteLine {
  const base = { line, done: false };
  if (!raw.trim()) return { ...base, kind: 'blank', spans: [] };
  if (RULE.test(raw)) return { ...base, kind: 'rule', spans: [] };
  const check = CHECK.exec(raw);
  if (check) {
    const done = Boolean(check[2]!.trim());
    return { ...base, ...depthOf(raw), kind: 'check', spans: spansOf(check[4]!), done };
  }
  const heading = HEADING.exec(raw);
  if (heading)
    return { ...base, kind: 'heading', level: heading[1]!.length, spans: spansOf(heading[2]!) };
  const quote = QUOTE.exec(raw);
  if (quote) return { ...base, kind: 'quote', spans: spansOf(quote[1]!) };
  const item = ITEM.exec(raw);
  if (item) return { ...base, ...depthOf(raw), kind: 'item', spans: spansOf(item[2]!) };
  const number = NUMBER.exec(raw);
  if (number) {
    const spans = spansOf(number[3]!);
    return { ...base, ...depthOf(raw), kind: 'number', marker: number[2]!, spans };
  }
  return { ...base, kind: 'text', spans: spansOf(raw) };
}

const ROW = /^\s*\|.*\|\s*$/;
// a linha dos traços, logo abaixo do cabeçalho: é ela que faz das barras uma tabela
const DIVIDER = /^\s*\|(\s*:?-+:?\s*\|)+\s*$/;

const cellsOf = (raw: string) =>
  raw
    .trim()
    .slice(1, -1)
    .split(/(?<!\\)\|/)
    .map((cell) => spansOf(cell.trim().replace(/\\\|/g, '|')));

/** O texto de uma linha da tabela, para o resumo da nota na lista. */
const rowText = (cells: NoteSpan[][]): NoteSpan[] =>
  cells.flatMap((cell, i) => (i ? [{ text: ' · ' }, ...cell] : cell));

/** A tabela que começa em `from`: o cabeçalho, os traços e as linhas seguintes com barras. */
function readTable(raws: string[], from: number): NoteLine[] {
  const header = cellsOf(raws[from]!);
  const rows = [header];
  const parts: NoteLine[] = [{ kind: 'table-part', line: from + 1, done: false, spans: [] }];
  for (let line = from + 2; line < raws.length && ROW.test(raws[line]!); line++) {
    const cells = cellsOf(raws[line]!);
    // toda linha com o tamanho do cabeçalho
    rows.push(header.map((_, i) => cells[i] ?? []));
    parts.push({ kind: 'table-part', line, done: false, spans: rowText(cells) });
  }
  return [{ kind: 'table', line: from, done: false, spans: rowText(header), rows }, ...parts];
}

export function readNote(body: string): NoteLine[] {
  const raws = body.split('\n');
  const lines: NoteLine[] = [];
  let inCode = false;
  while (lines.length < raws.length) {
    const line = lines.length;
    const raw = raws[line]!;
    if (FENCE.test(raw)) {
      inCode = !inCode;
      lines.push({ kind: 'fence', line, done: false, spans: [] });
    } else if (inCode) {
      lines.push({ kind: 'code', line, done: false, spans: [{ text: raw }] });
    } else if (ROW.test(raw) && DIVIDER.test(raws[line + 1] ?? '')) {
      lines.push(...readTable(raws, line));
    } else {
      lines.push(readLine(raw, line));
    }
  }
  return lines;
}

/** A linha sem as marcas. */
export const noteLineText = ({ spans }: NoteLine) =>
  spans
    .map(({ text }) => text)
    .join('')
    .trim();

const previewMark = ({ kind, done }: NoteLine) => {
  if (kind === 'check') return done ? '☑ ' : '☐ ';
  return kind === 'item' ? '• ' : '';
};
const preview = (line: NoteLine) =>
  (line.kind === 'number' ? `${line.marker}. ` : previewMark(line)) + noteLineText(line);

/** O que aparece na lista: sem título, vale a primeira linha escrita. */
export function noteSummary({ title, body }: Pick<Note, 'title' | 'body'>) {
  const lines = readNote(body);
  const checks = lines.filter(({ kind }) => kind === 'check');
  const texts = lines.filter((line) => noteLineText(line));
  const first = title.trim() ? undefined : texts.shift();
  const name = title.trim() || (first && noteLineText(first)) || 'Nota vazia';
  return {
    name: name.length > 90 ? `${name.slice(0, 90).trimEnd()}…` : name,
    preview: texts.map(preview).join('\n').slice(0, 240),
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

const sameLink = (a: NoteLink, b: NoteLink) => a.kind === b.kind && a.id === b.id;

export const hasLink = ({ links = [] }: Pick<Note, 'links'>, link: NoteLink): boolean =>
  links.some((own) => sameLink(own, link));

/** As notas que apontam para isto. */
export const notesLinkedTo = (notes: readonly Note[], link: NoteLink): Note[] =>
  notes.filter((note) => hasLink(note, link));

const TASK_NAME_MAX = 140;

/** O trecho como tarefa: a primeira linha dá o nome e, se sobrar texto, ele vai inteiro para a descrição. */
export function taskFromText(text: string): { name: string; description?: string } | null {
  const lines = readNote(text).filter((line) => noteLineText(line));
  const first = lines[0] && noteLineText(lines[0]);
  if (!first) return null;
  if (lines.length === 1 && first.length <= TASK_NAME_MAX) return { name: first };
  const name = first.length > TASK_NAME_MAX ? `${first.slice(0, TASK_NAME_MAX - 1).trimEnd()}…` : first;
  return { name, description: lines.map(preview).join('\n') };
}

/** O que está escolhido no campo de escrever; sem nada escolhido, a linha do cursor. */
export const pickedText = (body: string, start: number, end: number): string =>
  start === end ? body.slice(lineStart(body, start), lineEnd(body, end)) : body.slice(start, end);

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
  // pelo que a tela mostra: um `[ ]` dentro de um bloco de código não é item
  const last = readNote(body).reduce((found, { kind }, i) => (kind === 'check' ? i : found), -1);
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
  const number = check || item ? null : NUMBER.exec(line);
  if (!check && !item && !number) return null;
  const text = check?.[4] ?? item?.[2] ?? number![3]!;
  // antes do texto do item, Enter só abre uma linha
  if (caret - start < line.length - text.length) return null;
  if (!text.trim()) return { start, end, text: '', caret: start };
  const next = () => number![1]!.replace(number![2]!, String(Number(number![2]) + 1));
  const mark = check ? `${check[1]} ${check[3]}` : (item?.[1] ?? next());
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
      const bare =
        CHECK.exec(line)?.[4] ??
        HEADING.exec(line)?.[2] ??
        ITEM.exec(line)?.[2] ??
        NUMBER.exec(line)?.[3] ??
        line;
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
