import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subject, type Observable } from 'rxjs';
import { ViewCache } from '../cache/view-cache.service';
import { dataChanges, type DataChange } from './change-feed';
import { VIEWS_BY_SOURCE, viewTag, type LiveView } from './views';

/** O aviso que sai no fluxo SSE. O Frontend busca de novo; os dados não vão no aviso. */
export interface ViewUpdatedMessage {
  type: 'view.updated';
  view: LiveView;
  /** Só quando todas as mudanças juntadas foram no mesmo projeto. */
  projectId?: string;
  /** Só quando todas vieram da mesma aba: ela já tem o dado e ignora o aviso. */
  origin?: string;
  /** Quando há dono conhecido; sem ele, o aviso vai a todos (hoje o app tem um usuário só). */
  userId?: string;
}

interface Pending {
  projects: Set<string | undefined>;
  origins: Set<string | undefined>;
  users: Set<string | undefined>;
}

/** Quanto esperar para juntar as gravações de uma mesma ação (salvar 40 tarefas vira um aviso). */
export const LIVE_BATCH_MS = 150;

/**
 * Ouve as gravações (`dataChanges`), derruba na hora o cache das visões afetadas e, depois de juntar o que chegou
 * no mesmo instante, avisa os fluxos SSE de quais visões mudaram (Fase 7, Onda C, item 8).
 */
@Injectable()
export class LiveUpdatesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LiveUpdatesService.name);
  private readonly messages = new Subject<ViewUpdatedMessage>();
  private readonly pending = new Map<LiveView, Pending>();
  private timer: NodeJS.Timeout | null = null;
  private unsubscribe: (() => void) | null = null;

  constructor(private readonly views: ViewCache) {}

  onModuleInit(): void {
    this.unsubscribe = dataChanges.subscribe((change) => this.onChange(change));
  }

  onModuleDestroy(): void {
    this.unsubscribe?.();
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.messages.complete();
  }

  /** Os avisos, para o controller do fluxo filtrar por usuário. */
  get updates(): Observable<ViewUpdatedMessage> {
    return this.messages.asObservable();
  }

  onChange(change: DataChange): void {
    const affected = VIEWS_BY_SOURCE[change.source] ?? [];
    // o cache cai já, antes da resposta da gravação: a próxima leitura recalcula
    this.views.invalidate(affected.map(viewTag));
    for (const view of affected) {
      const entry = this.pending.get(view) ?? {
        projects: new Set(),
        origins: new Set(),
        users: new Set(),
      };
      entry.projects.add(change.projectId);
      entry.origins.add(change.origin);
      entry.users.add(change.userId);
      this.pending.set(view, entry);
    }
    if (affected.length && !this.timer) {
      this.timer = setTimeout(() => this.flush(), LIVE_BATCH_MS);
      this.timer.unref?.();
    }
  }

  /** Manda um aviso por visão com o que juntou (público para os testes). */
  flush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const batch = [...this.pending.entries()];
    this.pending.clear();
    for (const [view, entry] of batch) {
      const single = (set: Set<string | undefined>) =>
        set.size === 1 ? ([...set][0] ?? undefined) : undefined;
      const message: ViewUpdatedMessage = { type: 'view.updated', view };
      const projectId = single(entry.projects);
      const origin = single(entry.origins);
      const userId = single(entry.users);
      if (projectId) message.projectId = projectId;
      if (origin) message.origin = origin;
      if (userId) message.userId = userId;
      this.messages.next(message);
    }
    if (batch.length) this.logger.debug(`avisos: ${batch.map(([view]) => view).join(', ')}`);
  }
}
