// Notificações do navegador (API `Notification`, só com o app aberto) com plano B nos avisos em pergaminho do app.
// Usado pelos lembretes de hábito e, nas próximas ondas, pelos de prazo e de inatividade.
import { notify, type NoticeType } from '~/composables/ui/useNotice';

export type NotificationSupport = NotificationPermission | 'unsupported';

export interface BrowserNotificationOptions {
  title: string;
  body?: string;
  /** Mesma `tag` substitui a notificação anterior em vez de empilhar. */
  tag?: string;
  /** Silenciadas pelo usuário: nada é mostrado. */
  silenced?: boolean;
}

/** `browser`: notificação do sistema; `app`: aviso em pergaminho; `silenced`: nada foi mostrado. */
export type NotifyChannel = 'browser' | 'app' | 'silenced';

export function notificationSupport(): NotificationSupport {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationSupport> {
  if (notificationSupport() === 'unsupported') return 'unsupported';
  return Notification.requestPermission();
}

/** Mostra só a notificação do navegador. Devolve se chegou a criá-la. */
export function showBrowserNotification({
  title,
  body,
  tag,
  silenced = false,
}: BrowserNotificationOptions): boolean {
  if (silenced || notificationSupport() !== 'granted') return false;
  try {
    new Notification(title, { body, tag });
    return true;
  } catch (error) {
    console.error('Falha ao criar a notificação do navegador:', error);
    return false;
  }
}

/** Notificação do navegador quando há permissão; senão, um aviso em pergaminho. Silenciada, não mostra nada. */
export function notifyUser(
  options: BrowserNotificationOptions & { fallbackType?: NoticeType },
): NotifyChannel {
  if (options.silenced) return 'silenced';
  if (showBrowserNotification(options)) return 'browser';
  notify(
    options.body ? `${options.title}: ${options.body}` : options.title,
    options.fallbackType ?? 'info',
  );
  return 'app';
}

/** Chave do dia no fuso local (`2026-12-03`). */
export function localDayKey(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Registro dos ids já avisados hoje, guardado no `localStorage`: evita avisar duas vezes o mesmo item no mesmo dia,
 * mesmo recarregando a página. Ao virar o dia, o registro começa vazio.
 */
export function createDailyLog(storageKey: string, now: () => Date = () => new Date()) {
  const read = (): { date: string; ids: string[] } => {
    if (typeof window === 'undefined') return { date: '', ids: [] };
    try {
      const parsed = JSON.parse(window.localStorage.getItem(storageKey) || 'null');
      return {
        date: String(parsed?.date || ''),
        ids: Array.isArray(parsed?.ids) ? parsed.ids.map((id: unknown) => String(id)) : [],
      };
    } catch {
      return { date: '', ids: [] };
    }
  };

  const today = () => {
    const state = read();
    return state.date === localDayKey(now()) ? state : { date: localDayKey(now()), ids: [] };
  };

  return {
    has: (id: string) => today().ids.includes(String(id)),
    add: (id: string) => {
      if (typeof window === 'undefined') return;
      const state = today();
      if (state.ids.includes(String(id))) return;
      try {
        window.localStorage.setItem(
          storageKey,
          JSON.stringify({ ...state, ids: [...state.ids, String(id)] }),
        );
      } catch {
        // sem `localStorage`: só deixa de lembrar entre recargas
      }
    },
  };
}
