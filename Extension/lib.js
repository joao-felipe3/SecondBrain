/** O mesmo número está em `Desktop/src-tauri/src/bridge.rs`. */
export const ENDPOINT = 'http://127.0.0.1:47615';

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

/** Um pedido ao cliente; `null` se ele não respondeu direito. */
async function ask(path, body, fetcher) {
  try {
    const response = await fetcher(ENDPOINT + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(3000),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/**
 * Conta ao cliente a aba atual. Volta o estado dele e, conforme o caso, o endereço para onde sair (`leave`), o que pôr
 * no lugar do site (`block`) ou o pedido de perguntar de novo (`again`).
 */
export async function send(report, fetcher = fetch) {
  const reply = await ask('/tab', report, fetcher);
  if (!Object.hasOwn(STATES, reply?.state ?? '')) {
    return { state: 'unreachable', leave: null, block: null, again: false };
  }
  return {
    state: reply.state,
    leave: originOf(reply.leave) ? reply.leave : null,
    block: reply.block ?? null,
    again: reply.again === true,
  };
}

/** Registra a escolha na tela da intenção. Volta para onde ir, quando for "voltar para a tarefa". */
export async function choose(block, choice, fetcher = fetch) {
  const { place, category, phase, endsAt } = block;
  const reply = await ask('/choose', { place, category, phase, endsAt, choice }, fetcher);
  return originOf(reply?.home) ? reply.home : null;
}

/** Encerra o contrato de foco na hora. `false` se o Guardião não respondeu. */
export async function emergency(fetcher = fetch) {
  return (await ask('/emergency', {}, fetcher)) !== null;
}

/** O bloqueio e o endereço original viajam no `#` da página, que não sai do navegador. */
export const packBlock = (block, url) => encodeURIComponent(JSON.stringify({ ...block, url }));

export function unpackBlock(hash) {
  try {
    const data = JSON.parse(decodeURIComponent(hash.replace(/^#/, '')));
    return originOf(data?.url) ? data : null;
  } catch {
    return null;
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
