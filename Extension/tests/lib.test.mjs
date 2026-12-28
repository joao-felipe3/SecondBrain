import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import {
  badgeOf,
  browserOf,
  choose,
  emergency,
  ENDPOINT,
  hostOf,
  isHardBlock,
  latestOnly,
  lockedInView,
  look,
  originOf,
  packBlock,
  send,
  startPass,
  STATES,
  unpackBlock,
} from '../lib.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const bridge = read('../../Desktop/src-tauri/src/bridge.rs');

function youtubePageMessages(path, channelId = null) {
  const messages = [];
  const element = () => ({ style: {}, setAttribute() {}, remove() {}, textContent: '' });
  const body = { classList: { toggle() {} }, append() {} };
  const document = {
    body,
    documentElement: { append() {} },
    querySelector: (selector) =>
      selector === 'meta[itemprop="channelId"]' && channelId ? { content: channelId } : null,
    querySelectorAll: () => [],
    getElementById: () => null,
    createElement: element,
    addEventListener() {},
  };
  const chrome = {
    runtime: {
      sendMessage: async (message) => {
        messages.push(JSON.parse(JSON.stringify(message)));
        return { blocked: false };
      },
    },
  };
  runInNewContext(read('../youtube-content.js'), {
    chrome,
    document,
    location: {
      href: `https://www.youtube.com${path}`,
      origin: 'https://www.youtube.com',
      pathname: path.split('?')[0],
    },
    URL,
    Date,
    MutationObserver: class {
      observe() {}
    },
    window: { addEventListener() {} },
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
  });
  return new Promise((resolve) => setImmediate(() => resolve(messages)));
}

test('só o domínio sai da URL', () => {
  assert.equal(hostOf('https://www.instagram.com/direct/ana?t=1#x'), 'instagram.com');
  assert.equal(hostOf('https://ana:senha@m.x.com:8443/a'), 'm.x.com');
  for (const url of [undefined, '', 'chrome://newtab', 'file:///C:/x.html', 'about:blank', 'http://']) {
    assert.equal(hostOf(url), null);
  }
});

test('reconhece o Edge, que também se diz Chrome', () => {
  assert.equal(browserOf('Mozilla/5.0 Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0'), 'edge');
  assert.equal(browserOf('Mozilla/5.0 Chrome/143.0.0.0 Safari/537.36'), 'chrome');
});

test('o endereço e o id são os que o cliente espera', () => {
  const port = bridge.match(/PORT: u16 = ([\d_]+)/)[1].replaceAll('_', '');
  assert.equal(new URL(ENDPOINT).port, port);
  const key = Buffer.from(JSON.parse(read('../manifest.json')).key, 'base64');
  const hash = createHash('sha256').update(key).digest('hex').slice(0, 32);
  const id = hash.replace(/./g, (x) => String.fromCharCode(97 + parseInt(x, 16)));
  assert.ok(bridge.includes(`"chrome-extension://${id}"`));
  const manifest = JSON.parse(read('../manifest.json'));
  assert.deepEqual(manifest.optional_host_permissions, [
    'https://youtube.com/*',
    'https://www.youtube.com/*',
  ]);
});

test('cada resposta do cliente tem um texto, e o resto é "fechado"', async () => {
  const agent = read('../../Desktop/src-tauri/src/agent.rs');
  const closed = { state: 'unreachable', leave: null, block: null, pass: null, again: false };
  for (const state of Object.keys(STATES)) {
    if (state !== 'unreachable') assert.ok(agent.includes(`"${state}"`), state);
    assert.deepEqual(await send({}, async () => Response.json({ state })), { ...closed, state });
  }
  assert.deepEqual(await send({}, async () => new Response('', { status: 403 })), closed);
  assert.deepEqual(await send({}, async () => Response.json({ state: 'toString' })), closed);
  assert.deepEqual(await send({}, () => Promise.reject(new TypeError('fetch'))), closed);
});

test('só sai do site para um endereço http', async () => {
  const leave = async (url) =>
    (await send({}, async () => Response.json({ state: 'watching', leave: url }))).leave;
  assert.equal(await leave('http://localhost:8080'), 'http://localhost:8080');
  assert.equal(await leave('javascript:alert(1)'), null);
  assert.equal(originOf('http://localhost:8080/day?x=1'), 'http://localhost:8080');
  assert.equal(originOf(undefined), null);
});

test('o bloqueio vai e volta pelo endereço da página, e só libera http', () => {
  const block = { place: 'x.com', message: 'Ler "1 página" & anotar', phase: 'focus', endsAt: 9 };
  const url = 'https://x.com/a?b=1&c=á#d';
  assert.deepEqual(unpackBlock(`#${packBlock(block, url)}`), { ...block, url });
  assert.equal(unpackBlock(`#${packBlock(block, 'javascript:alert(1)')}`), null);
  for (const hash of ['', '#', '#%', '#null']) assert.equal(unpackBlock(hash), null);
});

test('a escolha manda só o que o Guardião precisa, sem o endereço da página', async () => {
  let sent;
  const fetcher = async (url, init) => {
    sent = [url, JSON.parse(init.body)];
    return Response.json({ home: 'http://localhost:8080' });
  };
  const block = {
    place: 'x.com',
    category: 'social',
    phase: 'focus',
    endsAt: 9,
    url: 'https://x.com/a',
  };
  assert.equal(await choose(block, 'back', fetcher), 'http://localhost:8080');
  assert.equal(sent[0], `${ENDPOINT}/choose`);
  assert.deepEqual(sent[1], {
    place: 'x.com',
    category: 'social',
    phase: 'focus',
    endsAt: 9,
    choice: 'back',
  });
  assert.equal(await choose(block, 'pass', () => Promise.reject(new TypeError('fetch'))), null);
});

test('a emergência só diz que valeu se o Guardião respondeu', async () => {
  let asked;
  const ok = async (url, init) => {
    asked = [url, JSON.parse(init.body)];
    return Response.json({ ended: true });
  };
  assert.equal(await emergency('  ', ok), true);
  assert.deepEqual(asked, [`${ENDPOINT}/emergency`, {}]);
  await emergency(' visita ', ok);
  assert.deepEqual(asked[1], { reason: 'visita' });
  assert.ok(bridge.includes('"/emergency"'));
  assert.equal(await emergency('', () => Promise.reject(new TypeError('fetch'))), false);
});

test('a trava: pergunta se ainda cobre, começa o passe e diz por que não deu', async () => {
  const asked = [];
  const answer = (body) => async (url, init) => {
    asked.push([url.replace(ENDPOINT, ''), JSON.parse(init.body)]);
    return Response.json(body);
  };
  const down = () => Promise.reject(new TypeError('fetch'));
  const block = { place: 'manga.com', phase: 'lock' };
  assert.deepEqual(await look('chrome', 'manga.com', answer({ block })), block);
  assert.equal(await look('chrome', 'manga.com', answer({ block: null })), null);
  // sem o Guardião, não dá para dizer que abriu
  assert.equal(await look('chrome', 'manga.com', down), undefined);
  assert.equal(await startPass({ passId: 'p1' }, answer({ error: null })), null);
  assert.equal(
    await startPass({ rewardId: 'r1' }, answer({ error: 'O limite acabou.' })),
    'O limite acabou.',
  );
  assert.match(await startPass({ passId: 'p1' }, down), /não respondeu/);
  assert.deepEqual(asked, [
    ['/look', { browser: 'chrome', host: 'manga.com' }],
    ['/look', { browser: 'chrome', host: 'manga.com' }],
    ['/pass', { passId: 'p1' }],
    ['/pass', { rewardId: 'r1' }],
  ]);
  for (const path of ['"/look"', '"/pass"']) assert.ok(bridge.includes(path), path);
});

test('o canal identificado vai apenas ao Guardião local, e falha de identificação é avisada', async () => {
  let sent;
  const fetcher = async (url, init) => {
    sent = [url, JSON.parse(init.body)];
    return Response.json({ state: 'watching', youtubeWarning: true });
  };
  const reply = await send(
    {
      browser: 'chrome',
      host: 'youtube.com',
      youtubeChannelId: 'UCabcdefghijABCDEFGHIJ12',
      youtubeHandle: '@study',
      youtubeSurface: 'video',
      focused: true,
      canBlock: true,
    },
    fetcher,
  );
  assert.equal(reply.youtubeWarning, true);
  assert.equal(sent[0], `${ENDPOINT}/tab`);
  assert.deepEqual(sent[1], {
    browser: 'chrome',
    host: 'youtube.com',
    youtubeChannelId: 'UCabcdefghijABCDEFGHIJ12',
    youtubeHandle: '@study',
    youtubeSurface: 'video',
    focused: true,
    canBlock: true,
  });

  await look('chrome', 'youtube.com', fetcher, {
    channelId: 'UCabcdefghijABCDEFGHIJ12',
    handle: '@study',
    surface: 'video',
  });
  assert.deepEqual(sent[1], {
    browser: 'chrome',
    host: 'youtube.com',
    youtubeChannelId: 'UCabcdefghijABCDEFGHIJ12',
    youtubeHandle: '@study',
    youtubeSurface: 'video',
  });
  assert.deepEqual(badgeOf({ state: 'watching', youtubeWarning: true }), {
    text: '?',
    title: 'O Guardião não identificou o canal deste vídeo do YouTube.',
  });
});

test('a extensão reconhece o canal do vídeo sem transmitir URL ou título', async () => {
  const messages = await youtubePageMessages('/watch?v=private-video', 'UCabcdefghijABCDEFGHIJ12');
  assert.deepEqual(messages[0], {
    type: 'youtube-context',
    context: {
      channelId: 'UCabcdefghijABCDEFGHIJ12',
      handle: null,
      surface: 'video',
    },
  });
  assert.equal(messages[1]?.type, 'youtube-recommendations');
  assert.ok(messages.every((message) => !JSON.stringify(message).includes('private-video')));
});

test('a proteção não esconde resultados de busca nem vídeos do canal aberto', async () => {
  const messages = await youtubePageMessages('/results?search_query=study');
  assert.equal(messages[0]?.context.surface, 'search');
  assert.ok(messages.every((message) => message.type !== 'youtube-recommendations'));
});

test('a trava alcança a página à vista numa janela que não está em uso', async () => {
  const tab = (id, url, active = true) => ({ id, url, active });
  const windows = [
    { state: 'normal', tabs: [tab(1, 'https://manga.com/a'), tab(2, 'https://manga.com/b', false)] },
    { state: 'maximized', tabs: [tab(3, 'https://www.manga.com/c')] },
    { state: 'minimized', tabs: [tab(4, 'https://manga.com/d')] },
    { state: 'normal', tabs: [tab(5, 'chrome-extension://x/blocked.html')] },
    { state: 'normal', tabs: [tab(6, 'https://foco.com')] },
    { state: 'normal', tabs: [tab(7, 'https://livre.com')] },
    { state: 'normal', tabs: [tab(8, 'https://contrato.com')] },
    { state: 'normal', tabs: [tab(9, 'https://duro.com')] },
    { state: 'normal', tabs: [tab(10, 'https://suave.com')] },
    { state: 'normal' },
  ];
  const asked = [];
  const ask = async (host) => {
    asked.push(host);
    return {
      'manga.com': { phase: 'lock', hard: true },
      'foco.com': { phase: 'focus' },
      'livre.com': null,
      'contrato.com': { phase: 'contract', hard: true },
      'duro.com': { phase: 'escalation-hard', hard: true },
      'suave.com': { phase: 'escalation-soft', hard: false },
    }[host];
  };
  const ids = async (inUse) => (await lockedInView(windows, inUse, ask)).map(({ tab }) => tab.id);
  assert.deepEqual(await ids(1), [3, 8, 9]);
  assert.deepEqual(asked, [
    'manga.com',
    'foco.com',
    'livre.com',
    'contrato.com',
    'duro.com',
    'suave.com',
  ]);
  assert.deepEqual(await ids(null), [1, 3, 8, 9], 'com outro programa na frente');
  assert.deepEqual(
    await lockedInView(windows, null, async () => undefined),
    [],
    'Guardião sem resposta',
  );
});

test('isHardBlock reconhece bloqueio duro de trava, contrato e escalada', () => {
  assert.equal(isHardBlock({ phase: 'lock' }), true);
  assert.equal(isHardBlock({ phase: 'contract' }), true);
  assert.equal(isHardBlock({ phase: 'escalation-hard' }), true);
  assert.equal(isHardBlock({ phase: 'custom', hard: true }), true);
  assert.equal(isHardBlock({ phase: 'focus' }), false);
  assert.equal(isHardBlock({ phase: 'break' }), false);
  assert.equal(isHardBlock({ phase: 'escalation-soft', hard: false }), false);
  assert.equal(isHardBlock(null), false);
});

test('o ícone conta os minutos do passe e depois volta ao estado', () => {
  const pass = { name: 'Mangá', until: 600_000 };
  assert.equal(badgeOf({ state: 'watching', pass }, 0).text, '10m');
  assert.equal(badgeOf({ state: 'watching', pass }, 599_000).text, '1m');
  assert.match(badgeOf({ state: 'watching', pass }, 0).title, /^Mangá aberto até \d\d:\d\d$/);
  assert.deepEqual(badgeOf({ state: 'watching', pass }, 600_000), { text: '', title: 'De olho' });
  assert.equal(badgeOf({ state: 'paused', pass: null }).text, 'II');
});

test('trocas rápidas de aba viram uma execução a mais, com o dado mais novo', async () => {
  let runs = 0;
  let tab = 'a';
  const seen = [];
  const report = latestOnly(async () => {
    runs += 1;
    const read = tab;
    await new Promise((resolve) => setTimeout(resolve, 5));
    seen.push(read);
  });
  const first = report();
  tab = 'b';
  report();
  tab = 'c';
  await report();
  await first;
  assert.deepEqual([runs, seen], [2, ['a', 'c']]);
  await report();
  assert.equal(runs, 3);
});
