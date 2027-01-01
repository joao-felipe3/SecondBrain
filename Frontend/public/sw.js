/*
 * Service worker do SecondBrain: abre o app sem internet (Fase 17) e recebe os avisos com o app fechado (Fase 10).
 * Ele nunca guarda nem responde pela API: os dados sem internet são assunto de `composables/offline/`.
 */

// O build troca esta linha pela lista dos arquivos da versão (build/precache.ts). Vazia, no desenvolvimento, desliga
// tudo o que é offline.
const BUILD = { version: 'dev', files: [] };

const SHELL = '/200.html';
const SHELL_CACHE = `sb-shell-${BUILD.version}`;
const IMAGE_CACHE = 'sb-images';
const FONT_CACHE = 'sb-fonts';
const MAX_IMAGES = 150;
/** Com sinal ruim a página não fica branca esperando: depois disto abre a cópia guardada. */
const SLOW_PAGE_MS = 4000;
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  if (!BUILD.files.length) return;
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      Promise.all(
        BUILD.files.map((file) =>
          // o nome dos arquivos de `_nuxt` muda com o conteúdo; os outros precisam vir da rede
          cache.add(new Request(file, { cache: file.startsWith('/_nuxt/') ? 'default' : 'reload' })),
        ),
      ),
    ),
  );
  // sem `skipWaiting`: a versão nova espera as abas abertas fecharem, e nenhuma fica com arquivos misturados
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith('sb-shell-') && name !== SHELL_CACHE)
            .map((name) => caches.delete(name)),
        ),
      ),
  );
});

/** A rede primeiro, para a pessoa ter sempre a versão nova; sem ela, a casca guardada monta qualquer página. */
async function openPage(request) {
  const network = fetch(request);
  network.catch(() => undefined);
  const slow = new Promise((resolve) => setTimeout(resolve, SLOW_PAGE_MS));
  const response = await Promise.race([network, slow]).catch(() => undefined);
  if (response && response.status < 500) return response;
  return (await caches.match(SHELL)) ?? network;
}

/** Arquivo desta versão do app: a cópia guardada vale até o próximo service worker. */
async function keptFile(request) {
  const cached = await caches.match(request, { ignoreVary: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await keep(SHELL_CACHE, request, response.clone());
  return response;
}

/** Devolve a cópia na hora e atualiza por trás, para a próxima vez. */
async function cachedThenRefreshed(event, cacheName, request, limit) {
  const cached = await caches.match(request, { ignoreVary: true });
  const fresh = fetch(request).then(async (response) => {
    if (response.ok) await keep(cacheName, request, response.clone(), limit);
    return response;
  });
  if (!cached) return fresh;
  event.waitUntil(fresh.catch(() => undefined));
  return cached;
}

async function keep(cacheName, request, response, limit = Infinity) {
  try {
    const cache = await caches.open(cacheName);
    await cache.put(request, response);
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map((key) => cache.delete(key)));
  } catch {
    // aparelho sem espaço: o arquivo só não fica guardado
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (!BUILD.files.length || request.method !== 'GET') return;
  const url = new URL(request.url);

  if (FONT_HOSTS.includes(url.hostname)) {
    // o CSS da fonte é pedido sem CORS, e uma resposta assim não dá para conferir nem reaproveitar
    const readable = new Request(request.url, { mode: 'cors', credentials: 'omit' });
    event.respondWith(cachedThenRefreshed(event, FONT_CACHE, readable));
    return;
  }
  if (url.origin !== self.location.origin || /^\/api(\/|$)/.test(url.pathname)) return;

  if (request.mode === 'navigate') event.respondWith(openPage(request));
  else if (url.pathname === '/_nuxt/builds/latest.json') return;
  else if (url.pathname.startsWith('/_nuxt/') || BUILD.files.includes(url.pathname)) {
    event.respondWith(keptFile(request));
  } else if (request.destination === 'image') {
    event.respondWith(cachedThenRefreshed(event, IMAGE_CACHE, request, MAX_IMAGES));
  }
});

/** As telas abertas ficam sabendo do que apareceu: o "Enviar teste" espera por isto, e o cronômetro se acerta. */
async function tellPages(tag) {
  const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const page of pages) page.postMessage({ type: 'push-shown', tag });
}

/** Com o app na frente da pessoa, o cartão da Vigília já aparece ali, e o aviso do sistema diria o mesmo. */
async function isInFront() {
  const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return pages.some((page) => page.focused);
}

const REMINDER_ACTIONS = [
  { action: 'done', title: 'Concluir' },
  { action: 'snooze', title: 'Adiar 1 h' },
];

/** Os botões que mexem no relógio do foco, que vive no app. Os outros vão direto ao servidor. */
const APP_ACTIONS = ['pause', 'more10'];

/** Um botão do aviso respondido por fora do app. A chave dele vale uma vez e dispensa a sessão. */
async function answer(path, key, action, url) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ key, action }),
  }).catch(() => null);
  if (response && response.ok) return;
  const titles = {
    409: 'Ainda faltam passos do checklist',
    410: 'Este aviso já foi respondido',
  };
  await self.registration.showNotification(
    (response && titles[response.status]) || 'Não deu para responder daqui',
    {
      body: 'Toque para abrir o app.',
      tag: 'reminder-problem',
      icon: '/icons/notice-192.png',
      data: { url },
    },
  );
}

/** Entrega o toque à página aberta; sem nenhuma, abre o app com ele no endereço. */
async function askApp(action, { at, timer }) {
  const taskId = timer?.taskId ?? '';
  const [page] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (!page) return self.clients.openWindow(`/?notice=${action}&at=${at}&task=${taskId}`);
  page.postMessage({ type: 'notice-action', action, at, taskId });
  return page.focus?.();
}

self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = {
    title: 'SecondBrain RPG',
    body: 'Você tem uma atualização na sua expedição.',
    tag: 'secondbrain',
  };
  try {
    const parsed = event.data.json();
    payload = { ...payload, ...parsed };
  } catch {
    payload.body = event.data.text();
  }

  event.waitUntil(show(payload));
});

async function show(payload) {
  const data = payload.data || {};
  if (data.card && (await isInFront())) return;
  // lembrete com hora marcada: os dois botões, e fica na tela até a pessoa responder
  const isReminder = Boolean(data.reminderKey);
  await self.registration.showNotification(payload.title, {
    body: payload.body,
    tag: payload.tag || 'secondbrain',
    icon: '/icons/notice-192.png',
    data,
    // sem isto, um aviso novo só trocaria em silêncio o texto do anterior da mesma `tag`
    renotify: Boolean(payload.renotify) || isReminder,
    ...(data.buttons ? { actions: data.buttons } : {}),
    ...(isReminder ? { actions: REMINDER_ACTIONS, requireInteraction: true, timestamp: data.at } : {}),
  });
  await tellPages(payload.tag);
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // o teste só fecha: sair da página perderia o que não foi salvo nas configurações
  if (event.notification.tag === 'push-test') return;
  const about = event.notification.data ?? {};
  if (event.action && about.reminderKey) {
    event.waitUntil(answer('/api/reminders/actions', about.reminderKey, event.action, about.url));
    return;
  }
  if (APP_ACTIONS.includes(event.action)) {
    event.waitUntil(askApp(event.action, about));
    return;
  }
  if (event.action && about.actionKey) {
    event.waitUntil(answer('/api/notice-actions', about.actionKey, event.action, about.url));
    return;
  }
  const { url, stay } = event.notification.data ?? {};
  const targetUrl = url || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          // com `stay`, o assunto está em qualquer sala: basta trazer o app para a frente
          if (!stay) client.navigate?.(targetUrl);
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
