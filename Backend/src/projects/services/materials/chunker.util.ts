/** Trecho de um material, com a página de origem para citar a fonte. */
export interface MaterialChunk {
  page: number;
  text: string;
}

const MAX_CHARS = 3200; // ~800 tokens
const OVERLAP_CHARS = 400; // ~100 tokens

/** Quebra o texto de cada página em trechos de ~800 tokens, com sobreposição, sem cortar no meio de palavra. */
export function chunkPages(pages: string[]): MaterialChunk[] {
  const chunks: MaterialChunk[] = [];
  pages.forEach((raw, index) => {
    const text = raw.replace(/\s+/g, ' ').trim();
    if (!text) return;
    let start = 0;
    while (start < text.length) {
      let end = Math.min(start + MAX_CHARS, text.length);
      if (end < text.length) {
        const space = text.lastIndexOf(' ', end);
        if (space > start + MAX_CHARS / 2) end = space;
      }
      chunks.push({ page: index + 1, text: text.slice(start, end).trim() });
      if (end >= text.length) break;
      start = Math.max(end - OVERLAP_CHARS, start + 1);
    }
  });
  return chunks;
}
