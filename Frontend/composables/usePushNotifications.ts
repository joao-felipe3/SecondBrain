import { ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { notifyUser } from '~/composables/ui/browserNotify';
import { getUserId } from '~/composables/utils/userId';

const permission = ref<NotificationPermission>(
  typeof Notification !== 'undefined' ? Notification.permission : 'default',
);
const subscribed = ref(false);
const supported = ref(
  typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window,
);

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

export function resetPushNotificationsState() {
  permission.value = typeof Notification !== 'undefined' ? Notification.permission : 'default';
  subscribed.value = false;
}

export function usePushNotifications() {
  const { get, post, fetch } = useApiFetch();

  async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
    if (!supported.value) return null;
    return navigator.serviceWorker.register('/sw.js');
  }

  async function enablePushNotifications(): Promise<{
    ok: boolean;
    fallback?: boolean;
    reason?: string;
  }> {
    if (!supported.value) {
      return { ok: false, fallback: true, reason: 'unsupported' };
    }

    const perm = await Notification.requestPermission();
    permission.value = perm;
    if (perm !== 'granted') {
      return { ok: false, fallback: true, reason: 'denied' };
    }

    const vapid = await get<{ publicKey: string | null; configured: boolean }>(
      '/notifications/push/vapid-key',
    );
    if (!vapid?.configured || !vapid.publicKey) {
      return { ok: false, fallback: true, reason: 'vapid-not-configured' };
    }

    const reg = await registerServiceWorker();
    if (!reg) return { ok: false, fallback: true, reason: 'sw-failed' };

    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapid.publicKey) as unknown as BufferSource,
    });
    const json = sub.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      return { ok: false, fallback: true, reason: 'invalid-subscription' };
    }

    const userId = encodeURIComponent(getUserId());
    await post(`/notifications/push/subscribe/${userId}`, {
      endpoint: json.endpoint,
      keys: {
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
      },
    });
    subscribed.value = true;
    return { ok: true };
  }

  async function disablePushNotifications(): Promise<void> {
    if (supported.value) {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      const existing = await reg?.pushManager.getSubscription();
      if (existing) {
        const endpoint = existing.endpoint;
        await existing.unsubscribe();
        await fetch('/notifications/push/subscribe', {
          method: 'DELETE',
          body: { userId: getUserId(), endpoint },
        });
      }
    }
    subscribed.value = false;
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
    notifyWithFallback,
  };
}
