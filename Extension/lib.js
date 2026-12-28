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
async function ask(path, body, fetcher, timeout = 3000) {
  try {
    const response = await fetcher(ENDPOINT + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/**
 * Conta ao cliente a aba atual. Volta o estado dele e, conforme o caso, o endereço para onde sair (`leave`), o que pôr
 * no lugar do site (`block`), o passe que está correndo (`pass`) ou o pedido de perguntar de novo (`again`).
 */
export async function send(report, fetcher = fetch) {
  const reply = await ask('/tab', report, fetcher);
  if (!Object.hasOwn(STATES, reply?.state ?? '')) {
    return { state: 'unreachable', leave: null, block: null, pass: null, again: false };
  }
  return {
    state: reply.state,
    leave: originOf(reply.leave) ? reply.leave : null,
    block: reply.block ?? null,
    pass: reply.pass ?? null,
    again: reply.again === true,
    ...(reply.youtubeWarning === true ? { youtubeWarning: true } : {}),
  };
}

/** Registra a escolha na tela da intenção. Volta para onde ir, quando for "voltar para a tarefa". */
export async function choose(block, choice, fetcher = fetch) {
  const { place, category, phase, endsAt } = block;
  const reply = await ask('/choose', { place, category, phase, endsAt, choice }, fetcher);
  return originOf(reply?.home) ? reply.home : null;
}

/** Encerra o contrato de foco e abre as fontes trancadas na hora. `false` se o Guardião não respondeu. */
export async function emergency(reason = '', fetcher = fetch) {
  return (await ask('/emergency', reason.trim() ? { reason: reason.trim() } : {}, fetcher)) !== null;
}

/** O site ainda precisa ficar coberto? `undefined` se o Guardião não respondeu; `null` se já está aberto. */
export async function look(browser, host, fetcher = fetch, context = {}) {
  const reply = await ask(
    '/look',
    {
      browser,
      host,
      youtubeChannelId: context.channelId,
      youtubeHandle: context.handle,
      youtubeSurface: context.surface,
    },
    fetcher,
  );
  return reply ? (reply.block ?? null) : undefined;
}

/** Bloqueio sem "deixar passar" imediato: trava das fontes, contrato de foco (item 13) ou nível 2 da escalada (item 15). */
export const isHardBlock = (block) =>
  Boolean(
    block?.hard ||
    block?.phase === 'lock' ||
    block?.phase === 'contract' ||
    block?.phase === 'escalation-hard',
  );

/**
 * Fontes em bloqueio duro que aparecem sem estar em uso, como um vídeo ao lado do editor. A aba em uso (`inUseId`)
 * já é tratada por `send`. Bloqueios suaves não entram: perguntar numa janela parada não ajuda.
 */
export async function lockedInView(windows, inUseId, ask) {
  const tabs = windows
    .filter((window) => window.state !== 'minimized')
    .flatMap((window) => window.tabs ?? [])
    .filter((tab) => tab.active && tab.id !== inUseId && hostOf(tab.url));
  const found = await Promise.all(
    tabs.map(async (tab) => ({ tab, block: await ask(hostOf(tab.url), tab.id) })),
  );
  return found.filter(({ block }) => isHardBlock(block));
}

/** Começa um passe guardado (`{ passId }`) ou o grátis do dia (`{ rewardId }`). Volta o motivo, se não deu. */
export async function startPass(pass, fetcher = fetch) {
  // o Guardião espera o servidor por até 10 s
  const reply = await ask('/pass', pass, fetcher, 12_000);
  return reply ? (reply.error ?? null) : 'O Guardião não respondeu. Tente de novo.';
}

/** O selo do ícone: o tempo que falta do passe ou, sem ele, o estado do Guardião. */
export function badgeOf({ state, pass, youtubeWarning = false }, now = Date.now()) {
  if (youtubeWarning) {
    return { text: '?', title: 'O Guardião não identificou o canal deste vídeo do YouTube.' };
  }
  if (!pass || pass.until <= now) return { text: STATES[state].badge, title: STATES[state].title };
  const time = new Date(pass.until).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return {
    text: `${Math.ceil((pass.until - now) / 60_000)}m`,
    title: `${pass.name} aberto até ${time}`,
  };
}

/** O bloqueio e o endereço original viajam no `#` da página, que não sai do navegador. */
export const packBlock = (block, url, context = {}) =>
  encodeURIComponent(
    JSON.stringify({
      ...block,
      url,
      ...(Object.keys(context).length ? { youtubeContext: context } : {}),
    }),
  );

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
