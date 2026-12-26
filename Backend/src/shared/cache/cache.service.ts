import { Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { envFlag, envString } from '../../config/env';

/**
 * Cache com Redis opcional e reserva em memória (P-01). Nasceu para os rascunhos da WBS e foi para `shared/` na Onda C
 * da Fase 7, para servir também as leituras das visões (`ViewCache`).
 */
@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);

  private draftsCache = new Map<string, { value: unknown; exp: number }>();
  private redisClient: Redis | null = null;
  private cacheTTLSeconds = 60 * 60 * 24; // 24h

  constructor() {
    this.initializeRedis();
  }

  private initializeRedis(): void {
    try {
      const redisUrl = envString('REDIS_URL');
      if (redisUrl) {
        const redisClient = new Redis(redisUrl, {
          lazyConnect: true,
          enableOfflineQueue: false,
          maxRetriesPerRequest: 1,
          connectTimeout: 2000,
        });

        const disableRedis = (): void => {
          if (this.redisClient !== redisClient) return;

          this.redisClient = null;
          try {
            redisClient.removeAllListeners();
            redisClient.disconnect();
          } catch {
            // Ignore shutdown errors and keep the in-memory fallback active.
          }
        };

        redisClient.on('error', disableRedis);
        redisClient.on('close', disableRedis);
        redisClient.on('end', disableRedis);

        this.redisClient = redisClient;
        void redisClient
          .connect()
          .then(() => {
            if (this.redisClient === redisClient) {
              this.logger.log('Redis cache enabled');
            }
          })
          .catch(() => disableRedis());
      }
    } catch {
      // Redis not available — fallback to in-memory cache
      this.redisClient = null;
    }
  }

  private isCacheDebugEnabled(): boolean {
    return envFlag('WBS_CACHE_DEBUG');
  }

  getBackendName(): 'redis' | 'memory' {
    return this.redisClient ? 'redis' : 'memory';
  }

  private cacheBackendName(): 'redis' | 'memory' {
    return this.getBackendName();
  }

  private logCache(
    event: 'hit' | 'miss' | 'set' | 'clear',
    key: string,
    extra?: Record<string, unknown>,
  ): void {
    if (!this.isCacheDebugEnabled()) return;
    const payload = {
      backend: this.cacheBackendName(),
      keyPrefix: String(key).split(':').slice(0, 3).join(':'),
      keyLen: String(key).length,
      ...(extra || {}),
    };

    this.logger.log(`[cache:${event}]`, payload);
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    try {
      const client = this.redisClient;
      if (client) {
        const raw = await client.get(key);
        if (!raw) {
          this.logCache('miss', key);
          return null;
        }
        this.logCache('hit', key);
        return JSON.parse(raw) as T;
      }
    } catch {
      // ignore redis errors
    }

    const entry = this.draftsCache.get(key);
    if (!entry) {
      this.logCache('miss', key);
      return null;
    }
    if (Date.now() > entry.exp) {
      this.draftsCache.delete(key);
      this.logCache('miss', key, { expired: true });
      return null;
    }
    this.logCache('hit', key);
    return entry.value as T;
  }

  /** Grava com validade de `ttlSeconds` (24 h, se não vier). */
  async set(key: string, value: unknown, ttlSeconds: number = this.cacheTTLSeconds): Promise<void> {
    try {
      const client = this.redisClient;
      if (client) {
        await client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
        this.logCache('set', key, {
          ttlSeconds,
          items: Array.isArray(value) ? value.length : 0,
        });
        return;
      }
    } catch {
      // ignore redis errors
    }

    const exp = Date.now() + ttlSeconds * 1000;
    this.draftsCache.set(key, { value, exp });
    this.logCache('set', key, {
      ttlSeconds,
      items: Array.isArray(value) ? value.length : 0,
    });
  }

  /**
   * Clear cached drafts for a project (both plain and plan-based keys)
   */
  async clearForProject(projectId: string): Promise<void> {
    const prefix1 = `drafts:${projectId}:`;
    const prefix2 = `drafts_with_plan:${projectId}:`;

    try {
      const client = this.redisClient;
      if (client) {
        // Use SCAN to iterate keys safely
        let cursor = '0';
        let deleted = 0;

        do {
          // scan for prefix1
          const [next, keys] = await client.scan(cursor, 'MATCH', `${prefix1}*`, 'COUNT', 100);
          cursor = next;
          if (keys && keys.length) {
            await Promise.all(keys.map((k: string) => client.del(k)));
            deleted += keys.length;
          }
        } while (cursor !== '0');

        cursor = '0';
        do {
          const [next, keys] = await client.scan(cursor, 'MATCH', `${prefix2}*`, 'COUNT', 100);
          cursor = next;
          if (keys && keys.length) {
            await Promise.all(keys.map((k: string) => client.del(k)));
            deleted += keys.length;
          }
        } while (cursor !== '0');

        if (deleted > 0) this.logCache('clear', `${prefix1}*`, { deleted });
        return;
      }
    } catch (err) {
      this.logger.warn(`redis cache clear error: ${err instanceof Error ? err.message : String(err)}`);
    }

    // In-memory fallback
    let deleted = 0;
    for (const k of Array.from(this.draftsCache.keys())) {
      if (k.startsWith(prefix1) || k.startsWith(prefix2)) {
        this.draftsCache.delete(k);
        deleted++;
      }
    }
    if (deleted > 0) this.logCache('clear', `${prefix1}*`, { deleted });
  }
}
