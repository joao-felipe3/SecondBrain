/** O mesmo número está em `Desktop/src-tauri/src/bridge.rs`. */
export const ENDPOINT = 'http://127.0.0.1:47615/tab';

/** Só o domínio: caminho, busca e título da página nunca saem do navegador. */
export function hostOf(url) {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

/** A origem de um endereço http(s), para reconhecer a aba do SecondBrain. */
export function originOf(url) {
  return /^https?:\/\//i.test(url ?? '') && URL.canParse(url) ? new URL(url).origin : null;
}

export function browserOf(userAgent) {
  return /\bEdg\//.test(userAgent) ? 'edge' : 'chrome';
}

export const STATES = {
  watching: {
    badge: '',
    title: 'De olho',
    detail: 'O Guardião está vendo o domínio da aba ativa.',
  },
  paused: {
    badge: 'II',
    title: 'Pausado',
    detail: 'O Guardião está pausado neste computador.',
  },
  off: {
    badge: 'II',
    title: 'Desligado no SecondBrain',
    detail: 'Ative o monitoramento nas Configurações, na parte de Vigília.',
  },
  disconnected: {
    badge: '!',
    title: 'Sem o SecondBrain',
    detail: 'O Guardião está aberto, mas ainda não conseguiu conectar ao SecondBrain.',
  },
  unreachable: {
    badge: '!',
    title: 'Guardião fechado',
    detail: 'Abra o Guardião neste computador. Até lá, nenhum site é contado.',
  },
};

/** Conta ao cliente a aba atual. Volta o estado dele e, se for hora de sair do site, o endereço para onde ir. */
export async function send(report, fetcher = fetch) {
  try {
    const response = await fetcher(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(report),
      signal: AbortSignal.timeout(3000),
    });
    const { state, leave } = response.ok ? await response.json() : {};
    if (!Object.hasOwn(STATES, state ?? '')) return { state: 'unreachable', leave: null };
    return { state, leave: originOf(leave) ? leave : null };
  } catch {
    return { state: 'unreachable', leave: null };
  }
}

/** Uma execução por vez; pedidos feitos durante ela viram só mais uma, com o dado mais novo. */
export function latestOnly(run) {
  let current = null;
  let next = null;
  return function trigger() {
    if (!current) {
      current = run().finally(() => (current = null));
      return current;
    }
    next ??= current.then(() => {
      next = null;
      return trigger();
    });
    return next;
  };
}
