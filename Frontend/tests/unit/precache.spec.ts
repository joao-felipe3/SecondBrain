import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { precacheFiles, writePrecache } from '~/build/precache';

const WORKER = readFileSync(join(process.cwd(), 'public/sw.js'), 'utf8');

describe('lista de arquivos do service worker', () => {
  let dir = '';
  const put = (path: string, content: string | Buffer = path) => {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), content);
  };
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'precache-'));
    put('sw.js', WORKER);
    put('200.html', '<script src="/_nuxt/entrada.js">');
    put('_nuxt/entrada.js', Buffer.alloc(500 * 1024));
    put('_nuxt/graficos.js', Buffer.alloc(500 * 1024));
    put('_nuxt/sala.js');
    put('imagens/phone/hall.webp');
    put('imagens/Entrada-expandida.webp');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('leva a casca, o código e a arte do celular; o pedaço pesado só se a casca pedir', () => {
    expect(precacheFiles(dir)).toEqual([
      '200.html',
      '_nuxt/entrada.js',
      '_nuxt/sala.js',
      'imagens/phone/hall.webp',
    ]);
  });

  it('a versão muda com o conteúdo, e escrever de novo na mesma pasta dá o mesmo resultado', () => {
    const first = writePrecache(dir);
    expect(readFileSync(join(dir, 'sw.js'), 'utf8')).toContain(`"version":"${first.version}"`);
    expect(writePrecache(dir)).toEqual(first);
    put('imagens/phone/hall.webp', 'arte nova');
    expect(writePrecache(dir).version).not.toBe(first.version);
  });
});

describe('service worker', () => {
  type Handler = (event: any) => void;

  /** Roda o `sw.js` de verdade com um navegador de mentira. */
  function start(files: string[]) {
    const handlers = new Map<string, Handler>();
    const kept = new Map<string, Response>();
    const urlOf = (key: string | Request) =>
      new URL(typeof key === 'string' ? key : key.url, 'https://app.test').href;
    const cache = {
      add: async (request: Request) => void kept.set(urlOf(request), new Response('guardado')),
      put: async (key: Request, response: Response) => void kept.set(urlOf(key), response),
      keys: async () => [],
      delete: async () => true,
    };
    const caches = {
      open: async () => cache,
      match: async (key: string | Request) => kept.get(urlOf(key))?.clone(),
      keys: async () => ['sb-shell-velha', 'sb-shell-v1', 'sb-data'],
      delete: vi.fn(async () => true),
    };
    const fetch = vi.fn(async () => new Response('da rede'));
    const self = {
      addEventListener: (name: string, handler: Handler) => handlers.set(name, handler),
      location: new URL('https://app.test/sw.js'),
    };
    class FakeRequest {
      constructor(
        readonly url: string,
        init: object = {},
      ) {
        Object.assign(this, { method: 'GET', mode: 'cors', destination: '' }, init);
      }
    }
    const source = WORKER.replace(
      /^const BUILD = .*;$/m,
      `const BUILD = ${JSON.stringify({ version: 'v1', files })};`,
    );
    new Function('self', 'caches', 'fetch', 'Request', source)(self, caches, fetch, FakeRequest);

    const waits: Promise<unknown>[] = [];
    const lifecycle = async (name: string) => {
      handlers.get(name)!({ waitUntil: (p: Promise<unknown>) => waits.push(p) });
      await Promise.all(waits);
    };
    /** O texto da resposta, ou `null` quando o service worker não se mete. */
    const ask = async (url: string, init: object = {}) => {
      const answers: Promise<Response>[] = [];
      handlers.get('fetch')!({
        request: new FakeRequest(new URL(url, 'https://app.test').href, init),
        respondWith: (p: Promise<Response>) => answers.push(p),
        waitUntil: () => undefined,
      });
      return answers[0] ? (await answers[0]).text() : null;
    };
    return { lifecycle, ask, fetch, caches };
  }
  const page = { mode: 'navigate', destination: 'document' };

  it('no desenvolvimento não faz nada', async () => {
    const { ask } = start([]);
    expect(await ask('/tasks', page)).toBeNull();
    expect(await ask('/_nuxt/a.js')).toBeNull();
  });

  it('nunca toca na API, em gravações nem em outros endereços', async () => {
    const { ask } = start(['/200.html']);
    expect(await ask('/api/tasks')).toBeNull();
    expect(await ask('/api/covers/1.png', { destination: 'image' })).toBeNull();
    expect(await ask('/x', { method: 'POST' })).toBeNull();
    expect(await ask('https://outro.test/a.png', { destination: 'image' })).toBeNull();
  });

  it('a página vem da rede; sem ela, com sinal ruim ou servidor fora, abre a casca', async () => {
    const { ask, lifecycle, fetch } = start(['/200.html']);
    await lifecycle('install');
    expect(await ask('/tasks', page)).toBe('da rede');
    fetch.mockRejectedValueOnce(new TypeError('sem rede'));
    expect(await ask('/tasks', page)).toBe('guardado');
    fetch.mockResolvedValueOnce(new Response('bad gateway', { status: 502 }));
    expect(await ask('/tasks', page)).toBe('guardado');

    vi.useFakeTimers();
    fetch.mockReturnValueOnce(new Promise(() => undefined));
    const slow = ask('/tasks', page);
    await vi.advanceTimersByTimeAsync(4000);
    vi.useRealTimers();
    expect(await slow).toBe('guardado');
  });

  it('o arquivo da versão sai da cópia, sem rede', async () => {
    const { ask, lifecycle, fetch } = start(['/200.html', '/_nuxt/a.js']);
    await lifecycle('install');
    expect(await ask('/_nuxt/a.js')).toBe('guardado');
    expect(fetch).not.toHaveBeenCalled();
    expect(await ask('/_nuxt/grafico.js')).toBe('da rede');
    expect(await ask('/_nuxt/grafico.js')).toBe('da rede');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('ao ativar, apaga só os arquivos das versões antigas, e não os dados da pessoa', async () => {
    const { lifecycle, caches } = start(['/200.html']);
    await lifecycle('activate');
    expect(caches.delete.mock.calls).toEqual([['sb-shell-velha']]);
  });
});
