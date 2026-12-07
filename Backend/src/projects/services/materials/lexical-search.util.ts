export interface SearchableChunk {
  text: string;
}

const STOPWORDS = new Set(
  'a o as os de da do das dos e em um uma para por com que se na no nas nos ao à é the of and to in for on'.split(
    ' ',
  ),
);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9一-鿿]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

/** BM25 simples: ordena os trechos pela relevância para a consulta, sem custo de IA. */
export function rankByBm25<T extends SearchableChunk>(chunks: T[], query: string, k = 5): T[] {
  const terms = [...new Set(tokenize(query))];
  if (terms.length === 0 || chunks.length === 0) return [];
  const docs = chunks.map((c) => tokenize(c.text));
  const avgLen = docs.reduce((s, d) => s + d.length, 0) / docs.length || 1;
  const df = new Map<string, number>();
  for (const term of terms) df.set(term, docs.filter((d) => d.includes(term)).length);
  const k1 = 1.5;
  const b = 0.75;
  const scored = chunks.map((chunk, i) => {
    const doc = docs[i];
    let score = 0;
    for (const term of terms) {
      const tf = doc.filter((t) => t === term).length;
      if (tf === 0) continue;
      const n = df.get(term) ?? 0;
      const idf = Math.log(1 + (docs.length - n + 0.5) / (n + 0.5));
      score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * doc.length) / avgLen)));
    }
    return { chunk, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b2) => b2.score - a.score)
    .slice(0, k)
    .map((s) => s.chunk);
}
