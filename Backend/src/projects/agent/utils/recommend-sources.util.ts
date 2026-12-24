import { rankByBm25 } from '../../services/materials/lexical-search.util';

export const MIN_RECOMMENDED_SOURCES = 3;
export const MAX_RECOMMENDED_SOURCES = 5;
/** Trecho da página que basta para medir a relevância. */
const RANKED_CHARS = 20_000;
/** Abaixo disto a página costuma ser só o aviso de cookies ou a tela de entrada: vai para o fim da fila. */
const THIN_PAGE_CHARS = 1000;

interface Candidate {
  url: string;
  finalUrl?: string;
  text?: string;
  /** Em quantas buscas a página apareceu, ou quantas vezes a pesquisa profunda a citou */
  mentions: number;
}

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

/**
 * As 3 a 5 páginas que abrem o Starter Pack: primeiro as mais apontadas pelas buscas, depois as que mais falam do
 * objetivo, uma por site. Conta em código, sem IA.
 */
export function recommendSources<T extends Candidate>(candidates: T[], objective: string): T[] {
  const readable = candidates.filter((c) => c.text?.trim());
  const ranked = rankByBm25(
    readable.map((source) => ({ source, text: source.text!.slice(0, RANKED_CHARS) })),
    objective,
    readable.length,
  ).map(({ source }) => source);
  const relevance = new Map(ranked.map((source, index) => [source, index]));
  const place = (source: T) => relevance.get(source) ?? readable.length;
  const thin = (source: T) => Number(source.text!.length < THIN_PAGE_CHARS);
  const ordered = [...readable].sort(
    (a, b) => thin(a) - thin(b) || b.mentions - a.mentions || place(a) - place(b),
  );

  const hosts = new Set<string>();
  const chosen: T[] = [];
  for (const source of ordered) {
    const host = hostOf(source.finalUrl ?? source.url);
    const relevant = relevance.has(source) || source.mentions > 1;
    if (hosts.has(host) || (!relevant && chosen.length >= MIN_RECOMMENDED_SOURCES)) continue;
    hosts.add(host);
    chosen.push(source);
    if (chosen.length === MAX_RECOMMENDED_SOURCES) break;
  }
  return chosen;
}
