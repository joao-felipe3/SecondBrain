import {
  fetchWebPageText,
  isPublicWebAddress,
  lookupPinnedAddress,
  validateWebSourceUrl,
  WebSourceFetchDependencies,
  WebSourceFetchError,
} from '../../../../src/projects/services/materials/web-source-fetch.util';

const PUBLIC = [{ address: '93.184.216.34', family: 4 }];
const page = (content: string) => Buffer.from(content, 'utf8');

describe('web-source-fetch.util', () => {
  it('returns pinned DNS in the array shape required by Node when all addresses are requested', () => {
    const callback = jest.fn();
    lookupPinnedAddress(PUBLIC[0], { all: true }, callback);
    expect(callback).toHaveBeenCalledWith(null, [PUBLIC[0]]);
  });

  it('returns the single pinned DNS address in the legacy callback shape', () => {
    const callback = jest.fn();
    lookupPinnedAddress(PUBLIC[0], { all: false }, callback);
    expect(callback).toHaveBeenCalledWith(null, PUBLIC[0].address, PUBLIC[0].family);
  });

  it('accepts only http(s) URLs on standard ports without credentials or local hostnames', () => {
    expect(validateWebSourceUrl('https://example.org/guide#section').hash).toBe('');
    for (const url of [
      'file:///etc/passwd',
      'http://user:pass@example.org/',
      'http://localhost/',
      'http://service.local/',
      'https://example.org:8443/',
    ]) {
      expect(() => validateWebSourceUrl(url)).toThrow(WebSourceFetchError);
    }
  });

  it('rejects private, loopback, link-local and reserved IP ranges', () => {
    for (const address of [
      '0.0.0.0',
      '10.1.2.3',
      '100.64.0.1',
      '127.0.0.1',
      '169.254.1.1',
      '172.16.0.1',
      '192.168.1.1',
      '198.18.0.1',
      '203.0.113.1',
      '224.0.0.1',
      '::1',
      'fc00::1',
      'fe80::1',
    ]) {
      expect(isPublicWebAddress(address)).toBe(false);
    }
    expect(isPublicWebAddress('93.184.216.34')).toBe(true);
  });

  it('extracts readable HTML while dropping scripts, navigation, and markup', async () => {
    const html = `<html><nav>Menu</nav><main><h1>Guia &amp; método</h1><p>${'Texto útil '.repeat(20)}</p><script>ignore()</script></main></html>`;
    const result = await fetchWebPageText('https://example.org/guide', {
      lookup: async () => PUBLIC,
      request: async () => ({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: page(html),
      }),
    });
    expect(result.text).toContain('Guia & método');
    expect(result.text).not.toContain('Menu');
    expect(result.text).not.toContain('ignore()');
  });

  it('decodes entities once and survives an invalid character code', async () => {
    const html = `<p>&amp;lt;b&amp;gt; &lt;i&gt; &#38;lt; &#65;&#x42; &#9999999999; &nbsp;${'Texto útil '.repeat(20)}</p>`;
    const result = await fetchWebPageText('https://example.org/guide', {
      lookup: async () => PUBLIC,
      request: async () => ({ status: 200, contentType: 'text/html', body: page(html) }),
    });
    expect(result.text).toContain('&lt;b&gt; <i> &lt; AB \uFFFD');
  });

  it('validates each redirect and blocks a redirect into loopback', async () => {
    const request = jest.fn(async () => ({
      status: 302,
      location: 'http://127.0.0.1/private',
      contentType: '',
      body: Buffer.alloc(0),
    }));
    const deps: WebSourceFetchDependencies = {
      lookup: async (host) => (host === 'example.org' ? PUBLIC : [{ address: '127.0.0.1', family: 4 }]),
      request,
    };
    await expect(fetchWebPageText('https://example.org/guide', deps)).rejects.toThrow(
      /privado ou reservado/,
    );
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('the error carries the last reachable page, never the private address', async () => {
    const run = (location: string) =>
      fetchWebPageText('https://busca.example/token', {
        lookup: async (host) => (host === '127.0.0.1' ? [{ address: host, family: 4 }] : PUBLIC),
        request: async (url) =>
          url.hostname === 'busca.example'
            ? { status: 302, location, contentType: '', body: Buffer.alloc(0) }
            : { status: 403, contentType: '', body: Buffer.alloc(0) },
      }).catch((error: unknown) => error);
    expect(await run('https://site.example/guia')).toMatchObject({
      message: 'A fonte respondeu com HTTP 403.',
      finalUrl: 'https://site.example/guia',
    });
    expect(await run('http://127.0.0.1/x')).not.toHaveProperty('finalUrl');
  });

  it('rejects mixed public and private DNS answers before connecting', async () => {
    const request = jest.fn();
    await expect(
      fetchWebPageText('https://example.org/guide', {
        lookup: async () => [...PUBLIC, { address: '10.0.0.5', family: 4 }],
        request,
      }),
    ).rejects.toThrow(/privado ou reservado/);
    expect(request).not.toHaveBeenCalled();
  });
});
