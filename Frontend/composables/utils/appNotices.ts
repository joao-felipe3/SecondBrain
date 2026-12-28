// Os avisos no app Android (ADR-044): a parte nativa faz o que, no navegador, é do service worker.

export interface AppNotices {
  state(): Promise<{
    permission: NotificationPermission;
    endpoint?: string | null;
    shownTag?: string | null;
    shownAt?: number;
  }>;
  register(): Promise<{ endpoint: string; key: string }>;
  unregister(): Promise<void>;
}

/** A ponte do app, ou `undefined` no navegador. */
export const appNotices = (): AppNotices | undefined =>
  (globalThis as { Capacitor?: { Plugins?: { Notices?: AppNotices } } }).Capacitor?.Plugins?.Notices;

/** Espera a parte nativa dizer que mostrou um aviso com esta `tag`, depois de `since`. */
export async function shownByApp(app: AppNotices, tag: string, since: number, waitMs: number) {
  for (let waited = 0; waited <= waitMs; waited += 500) {
    const { shownTag, shownAt = 0 } = await app.state();
    if (shownTag === tag && shownAt >= since) return true;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}
