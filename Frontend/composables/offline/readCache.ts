// A última resposta das leituras que montam as salas, para o app abrir sem internet (Fase 17, item 15). Fica no Cache
// Storage deste aparelho; sem ele (http fora do localhost, testes), nada é guardado e o app funciona como antes.

import { snapshotForToday } from './snapshot';
import type { CharacterSnapshot } from '../utils/character';

const CACHE = 'sb-data';
const KEPT = [
  /^\/(tasks|projects|habits\/dashboard|absences|week-priorities|life-areas|due-items|notes)$/,
  /^\/(settings|character|player)\/[^/]+$/,
  /^\/cognitive\/[^/]+\/brain-dump$/,
  /^\/routine\/[^/]+\/budget$/,
  /^\/anchors\/[^/]+\/day$/,
  // o Campo de Treino é para usar na academia (Fase 19, item 24)
  /^\/training\/(exercises|macrocycles|microcycles\/week|day-impact|workouts|analytics|pain-logs)$/,
];

const storage = () => (typeof caches === 'undefined' ? null : caches);
// um caminho que o site não tem: a cópia nunca se confunde com um arquivo de verdade
const keyOf = (path: string) => {
  // o fuso vai no pedido, mas a cópia é a mesma
  const clean = path.replace(/\?tzOffsetMinutes=-?\d+$/, '');
  return `/__dados${clean.startsWith('/') ? clean : `/${clean}`}`;
};

/** Esta leitura fica guardada no aparelho? */
export function isKeptRead(path: string): boolean {
  return KEPT.some((pattern) => pattern.test((path.startsWith('/') ? path : `/${path}`).split('?')[0]!));
}

export async function saveRead(path: string, data: unknown): Promise<void> {
  try {
    const cache = await storage()?.open(CACHE);
    await cache?.put(keyOf(path), new Response(JSON.stringify(data)));
  } catch {
    // aparelho sem espaço: só não abre sem internet
  }
}

/** A cópia guardada, ou `undefined` se esta leitura nunca foi feita neste aparelho. */
export async function loadRead<T>(path: string): Promise<T | undefined> {
  try {
    const cache = await storage()?.open(CACHE);
    const kept = await cache?.match(keyOf(path));
    if (!kept) return undefined;
    const data = await kept.json();
    return (path.startsWith('/character/') ? snapshotForToday(data as CharacterSnapshot) : data) as T;
  } catch {
    return undefined;
  }
}

/** Muda a cópia guardada: o que foi respondido sem internet continua lá se o app for reaberto. */
export async function editRead<T>(path: string, change: (kept: T) => T): Promise<void> {
  const kept = await loadRead<T>(path);
  if (kept !== undefined) await saveRead(path, change(kept));
}

/** Apaga tudo o que foi guardado (sair do app). */
export async function forgetReads(): Promise<void> {
  await storage()
    ?.delete(CACHE)
    .catch(() => false);
}
