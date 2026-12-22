import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  browserOf,
  choose,
  emergency,
  ENDPOINT,
  hostOf,
  latestOnly,
  originOf,
  packBlock,
  send,
  STATES,
  unpackBlock,
} from '../lib.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const bridge = read('../../Desktop/src-tauri/src/bridge.rs');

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
});

test('cada resposta do cliente tem um texto, e o resto é "fechado"', async () => {
  const agent = read('../../Desktop/src-tauri/src/agent.rs');
  const closed = { state: 'unreachable', leave: null, block: null, again: false };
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
  const ok = async (url) => {
    asked = url;
    return Response.json({ ended: true });
  };
  assert.equal(await emergency(ok), true);
  assert.equal(asked, `${ENDPOINT}/emergency`);
  assert.ok(bridge.includes('"/emergency"'));
  assert.equal(await emergency(() => Promise.reject(new TypeError('fetch'))), false);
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
