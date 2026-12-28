import { ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { notifyUser } from '~/composables/ui/browserNotify';
import { isApple, isStandalone } from '~/composables/ui/useInstallApp';
import { appNotices, shownByApp, type AppNotices } from '~/composables/utils/appNotices';
import { getUserId } from '~/composables/utils/userId';
import { NEEDS_NEW_SUBSCRIPTION, type PUSH_HELD, type PushProblem } from '~/composables/utils/pushText';

export type PushTestOutcome =
  { problem: PushProblem } | { arrived: boolean; held?: keyof typeof PUSH_HELD };

/** Quanto esperar o aviso de teste aparecer. */
const TEST_WAIT_MS = 12_000;
const SW_READY_MS = 10_000;
const SUBSCRIBE_MS = 30_000;

const permission = ref<NotificationPermission>(
  typeof Notification !== 'undefined' ? Notification.permission : 'default',
);
const subscribed = ref(false);
const inBrowser = () =>
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;
const supported = ref(!!appNotices() || inBrowser());

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

const giveUp = (ms: number) => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));

function sameKey(sub: PushSubscription, key: Uint8Array): boolean {
  const used = sub.options?.applicationServerKey;
  if (!used) return true;
  const bytes = new Uint8Array(used);
  return bytes.length === key.length && bytes.every((byte, i) => byte === key[i]);
}

/** O `sw.js` avisa as telas abertas quando mostra o teste. */
function waitForTest(): { promise: Promise<boolean>; stop: () => void } {
  let settle: (arrived: boolean) => void = () => undefined;
  const promise = new Promise<boolean>((resolve) => (settle = resolve));
  const onMessage = (event: MessageEvent) => {
    const { type, tag } = event.data ?? {};
    // `push-test-shown` é o nome no `sw.js` antigo, que atende esta página até todas as abas fecharem
    if (type === 'push-test-shown' || (type === 'push-shown' && tag === 'push-test')) settle(true);
  };
  const timer = setTimeout(() => settle(false), TEST_WAIT_MS);
  navigator.serviceWorker.addEventListener('message', onMessage);
  return {
    promise,
    stop: () => {
      clearTimeout(timer);
      navigator.serviceWorker.removeEventListener('message', onMessage);
    },
  };
}

export function resetPushNotificationsState() {
  permission.value = typeof Notification !== 'undefined' ? Notification.permission : 'default';
  subscribed.value = false;
}

export function usePushNotifications() {
  const { get, post, fetch } = useApiFetch();

  /** Inscreve o app Android, ou renova a inscrição, que o sistema pode trocar. */
  async function subscribeApp(app: AppNotices): Promise<PushProblem | null> {
    let here: Awaited<ReturnType<AppNotices['register']>>;
    try {
      here = await app.register();
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      if (code === 'denied') return 'app-denied';
      return code === 'unsupported' ? code : 'push-service';
    }
    await post(`/notifications/push/subscribe/${encodeURIComponent(getUserId())}`, {
      endpoint: here.endpoint,
      keys: { p256dh: 'fcm', auth: here.key },
    });
    return null;
  }

  async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
    if (!supported.value || appNotices()) return null;
    return navigator.serviceWorker.register('/sw.js');
  }

  /** Por que este aparelho não pode receber, antes mesmo de tentar. */
  function blocker(): PushProblem | null {
    if (!supported.value) {
      if (typeof window !== 'undefined' && window.isSecureContext === false) return 'insecure';
      return isApple(navigator) && !isStandalone() ? 'ios-not-installed' : 'unsupported';
    }
    return permission.value === 'denied' ? 'denied' : null;
  }

  async function subscriptionHere(): Promise<PushSubscription | null> {
    const reg = await navigator.serviceWorker.getRegistration('/sw.js');
    return (await reg?.pushManager.getSubscription()) ?? null;
  }

  /** O endereço de push deste navegador, quando os avisos do servidor chegam nele. */
  async function endpointHere(): Promise<string | null> {
    const app = appNotices();
    if (app) {
      const here = await app.state();
      return here.permission === 'granted' ? (here.endpoint ?? null) : null;
    }
    if (!supported.value || Notification.permission !== 'granted') return null;
    return (await subscriptionHere())?.endpoint ?? null;
  }

  /** A opção vale para a conta, e a inscrição para o aparelho: a tela precisa saber das duas. */
  async function checkThisDevice(): Promise<PushProblem | null> {
    const app = appNotices();
    if (app) {
      const here = await app.state();
      permission.value = here.permission;
      subscribed.value = here.permission === 'granted' && !!here.endpoint;
      if (subscribed.value) await subscribeApp(app).catch(() => undefined);
      return null;
    }
    if (typeof Notification !== 'undefined') permission.value = Notification.permission;
    const problem = blocker();
    subscribed.value = !problem && !!(await subscriptionHere().catch(() => null));
    return problem;
  }

  async function forgetSubscription(existing: PushSubscription): Promise<void> {
    await existing.unsubscribe();
    await fetch('/notifications/push/subscribe', {
      method: 'DELETE',
      body: { userId: getUserId(), endpoint: existing.endpoint },
    });
  }

  async function subscribeThisDevice(publicKey: string): Promise<PushProblem | null> {
    const key = urlBase64ToUint8Array(publicKey);
    let sub: PushSubscription;
    try {
      const reg = await registerServiceWorker();
      if (!reg) return 'sw-failed';
      // recém-registrado, ele ainda está instalando, e a inscrição falharia
      const ready = await Promise.race([navigator.serviceWorker.ready, giveUp(SW_READY_MS)]);
      if (!ready) return 'sw-failed';
      const existing = await reg.pushManager.getSubscription();
      // com outras chaves o navegador recusa uma segunda inscrição
      if (existing && !sameKey(existing, key)) await forgetSubscription(existing).catch(() => undefined);
      const subscribing = reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key as unknown as BufferSource,
      });
      // sem chegar ao serviço de avisos, o Chrome fica tentando sem fim
      const created = await Promise.race([subscribing, giveUp(SUBSCRIBE_MS)]);
      if (!created) return 'push-service';
      sub = created;
    } catch (error) {
      const name = (error as { name?: string } | null)?.name;
      if (name === 'NotAllowedError') return 'denied';
      if (name === 'AbortError') return 'push-service';
      return name === 'InvalidAccessError' ? 'vapid-not-configured' : 'sw-failed';
    }
    const { endpoint, keys } = sub.toJSON();
    if (!endpoint || !keys?.p256dh || !keys.auth) return 'push-service';
    await post(`/notifications/push/subscribe/${encodeURIComponent(getUserId())}`, {
      endpoint,
      keys: { p256dh: keys.p256dh, auth: keys.auth },
    });
    return null;
  }

  async function enablePushNotifications(): Promise<{
    ok: boolean;
    fallback?: boolean;
    reason?: PushProblem;
  }> {
    const fail = (reason: PushProblem) => {
      subscribed.value = false;
      return { ok: false, fallback: true, reason };
    };
    if (!supported.value) return fail(blocker() ?? 'unsupported');

    const app = appNotices();
    if (app) {
      const problem = await subscribeApp(app).catch(() => 'server' as const);
      permission.value = (await app.state()).permission;
      if (problem) return fail(problem);
      subscribed.value = true;
      return { ok: true };
    }

    permission.value = await Notification.requestPermission();
    if (permission.value === 'denied') return fail('denied');
    if (permission.value !== 'granted') return fail('dismissed');

    try {
      const vapid = await get<{ publicKey: string | null; configured: boolean }>(
        '/notifications/push/vapid-key',
      );
      if (!vapid?.configured || !vapid.publicKey) return fail('vapid-not-configured');
      const problem = await subscribeThisDevice(vapid.publicKey);
      if (problem) return fail(problem);
    } catch {
      return fail('server');
    }
    subscribed.value = true;
    return { ok: true };
  }

  async function disablePushNotifications(): Promise<void> {
    subscribed.value = false;
    const app = appNotices();
    if (app) {
      const { endpoint } = await app.state();
      await app.unregister();
      if (endpoint) {
        await fetch('/notifications/push/subscribe', {
          method: 'DELETE',
          body: { userId: getUserId(), endpoint },
        });
      }
      return;
    }
    const existing = supported.value ? await subscriptionHere() : null;
    if (existing) await forgetSubscription(existing);
  }

  /** Envia um aviso só para este aparelho e espera o service worker dizer que o mostrou. */
  async function sendPushTest(): Promise<PushTestOutcome> {
    const app = appNotices();
    const endpoint = app ? await endpointHere() : (await subscriptionHere().catch(() => null))?.endpoint;
    if (!endpoint) {
      subscribed.value = false;
      return { problem: 'no-subscriptions' };
    }
    const since = Date.now();
    const shown = app ? null : waitForTest();
    try {
      const result = await post<{
        sent: boolean;
        reason?: PushProblem;
        held?: keyof typeof PUSH_HELD;
      }>('/notifications/push/test', { endpoint });
      if (!result.sent) {
        const problem = result.reason ?? 'refused';
        if (NEEDS_NEW_SUBSCRIPTION.includes(problem)) subscribed.value = false;
        return { problem };
      }
      const arrived = shown
        ? await shown.promise
        : await shownByApp(app!, 'push-test', since, TEST_WAIT_MS);
      return { arrived, held: result.held };
    } catch {
      return { problem: 'server' };
    } finally {
      shown?.stop();
    }
  }

  function notifyWithFallback(title: string, body: string, tag = 'secondbrain') {
    notifyUser({ title, body, tag });
  }

  return {
    supported,
    permission,
    subscribed,
    registerServiceWorker,
    enablePushNotifications,
    disablePushNotifications,
    checkThisDevice,
    endpointHere,
    sendPushTest,
    notifyWithFallback,
  };
}
