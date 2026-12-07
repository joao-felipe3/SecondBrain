// A pesquisa na web chega em Markdown simples (títulos em **negrito**, listas com "*" ou "-", numeração "1."). Em vez de
// injetar HTML (texto de terceiros), vira blocos de dados que o componente desenha como elementos do Vue.

export interface TextPart {
  text: string;
  bold: boolean;
}

export type ResearchBlock =
  | { type: 'heading'; parts: TextPart[] }
  | { type: 'bullet'; level: number; parts: TextPart[] }
  | { type: 'paragraph'; parts: TextPart[] };

/** "a **b** c" vira três partes; asteriscos soltos de itálico e acentos graves somem. */
export function inlineParts(line: string): TextPart[] {
  const parts: TextPart[] = [];
  const clean = (t: string) => t.replace(/`/g, '').replace(/(^|\s)\*(?=\S)|(?<=\S)\*(?=\s|$)/g, '$1');
  for (const [i, chunk] of line.split('**').entries()) {
    const text = clean(chunk);
    if (text) parts.push({ text, bold: i % 2 === 1 });
  }
  return parts;
}

export function researchBlocks(source: string): ResearchBlock[] {
  const blocks: ResearchBlock[] = [];
  for (const raw of String(source ?? '').split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const bullet = /^(\s*)([*\-•])\s+(.*)$/.exec(raw);
    if (bullet) {
      const level = Math.min(2, Math.floor(bullet[1]!.length / 2));
      blocks.push({ type: 'bullet', level, parts: inlineParts(bullet[3]!) });
      continue;
    }
    const line = raw.trim().replace(/^#{1,6}\s+/, '');
    // "**1. Método recomendado**" ou "1. Método:" sozinho na linha é título de seção
    const wholeBold = /^\*\*(.+)\*\*:?$/.exec(line);
    const numbered = /^\d+\.\s+\S/.test(line) && line.length < 90;
    if (wholeBold || numbered) {
      blocks.push({ type: 'heading', parts: inlineParts(wholeBold ? wholeBold[1]! : line) });
    } else {
      blocks.push({ type: 'paragraph', parts: inlineParts(line) });
    }
  }
  return blocks;
}
