import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { CacheService } from './cache.service';

/** Quanto uma leitura guardada vale no máximo, mesmo sem nada mudar (rede de segurança: 10 min). */
export const VIEW_CACHE_TTL_SECONDS = 10 * 60;

interface StoredView<T> {
  /** Versão de cada etiqueta quando o cálculo começou. */
  tags: Record<string, string>;
  value: T;
}

/**
 * Leituras das visões guardadas por etiqueta (Fase 7, Onda C, item 8). Cada leitura leva etiquetas
 * (`view:gantt`, `user:<id>`…); invalidar uma etiqueta derruba na hora, sem ir ao Redis, tudo o que a levava.
 *
 * Cada etiqueta tem um contador em memória. A leitura guarda o contador de cada etiqueta de quando o cálculo
 * começou e só vale se nenhum mudou: o que mudar no meio do cálculo já sai velho. O contador começa com um id do
 * processo, para o Redis não servir o que outro processo (ou a subida anterior) guardou.
 */
@Injectable()
export class ViewCache {
  private readonly boot = randomUUID().slice(0, 8);
  private readonly versions = new Map<string, number>();

  constructor(private readonly cache: CacheService) {}

  /** A leitura guardada, se ainda valer; senão calcula, guarda e devolve. Erro do cálculo não é guardado. */
  async getOrCompute<T>(
    key: string,
    tags: readonly string[],
    compute: () => Promise<T>,
    ttlSeconds: number = VIEW_CACHE_TTL_SECONDS,
  ): Promise<T> {
    const cacheKey = `view:${key}`;
    const stored = await this.cache.get<StoredView<T>>(cacheKey);
    if (stored && this.isCurrent(stored.tags, tags)) return stored.value;

    const seen = this.snapshot(tags);
    const value = await compute();
    await this.cache.set(cacheKey, { tags: seen, value } satisfies StoredView<T>, ttlSeconds);
    return value;
  }

  /** Derruba tudo o que leva alguma destas etiquetas. Síncrono: a próxima leitura já recalcula. */
  invalidate(tags: Iterable<string>): void {
    for (const tag of tags) this.versions.set(tag, (this.versions.get(tag) ?? 0) + 1);
  }

  private versionOf(tag: string): string {
    return `${this.boot}:${this.versions.get(tag) ?? 0}`;
  }

  private snapshot(tags: readonly string[]): Record<string, string> {
    return Object.fromEntries(tags.map((tag) => [tag, this.versionOf(tag)]));
  }

  private isCurrent(seen: Record<string, string> | undefined, tags: readonly string[]): boolean {
    if (!seen) return false;
    return tags.every((tag) => seen[tag] === this.versionOf(tag));
  }
}
