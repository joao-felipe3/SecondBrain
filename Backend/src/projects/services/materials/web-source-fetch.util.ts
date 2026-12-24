import { lookup as dnsLookup } from 'node:dns/promises';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import { extractMaterialText } from './pdf-extract.util';

const MAX_REDIRECTS = 5;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_TEXT_CHARS = 80_000;
const REQUEST_TIMEOUT_MS = 8_000;

export class WebSourceFetchError extends Error {}

interface ResolvedAddress {
  address: string;
  family: number;
}

interface HttpResult {
  status: number;
  location?: string;
  contentType: string;
  body: Buffer;
}

export interface WebSourceFetchDependencies {
  lookup(hostname: string): Promise<ResolvedAddress[]>;
  request(url: URL, address: ResolvedAddress): Promise<HttpResult>;
}

type PinnedLookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | ResolvedAddress[],
  family?: number,
) => void;

/** Node 20+ pode pedir `all: true` para Happy Eyeballs; nesse caso o callback exige uma lista. */
export function lookupPinnedAddress(
  pinned: ResolvedAddress,
  options: { all?: boolean },
  callback: PinnedLookupCallback,
): void {
  if (options.all) callback(null, [pinned]);
  else callback(null, pinned.address, pinned.family);
}

function ipv4Number(address: string): number {
  return address.split('.').reduce((value, part) => (value * 256 + Number(part)) >>> 0, 0);
}

function inIpv4Range(address: string, network: string, bits: number): boolean {
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (ipv4Number(address) & mask) === (ipv4Number(network) & mask);
}

/** Bloqueia endereços privados, locais, reservados e faixas especiais antes de abrir conexão. */
export function isPublicWebAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const blocked: Array<[string, number]> = [
      ['0.0.0.0', 8],
      ['10.0.0.0', 8],
      ['100.64.0.0', 10],
      ['127.0.0.0', 8],
      ['169.254.0.0', 16],
      ['172.16.0.0', 12],
      ['192.0.0.0', 24],
      ['192.0.2.0', 24],
      ['192.88.99.0', 24],
      ['192.168.0.0', 16],
      ['198.18.0.0', 15],
      ['198.51.100.0', 24],
      ['203.0.113.0', 24],
      ['224.0.0.0', 4],
      ['240.0.0.0', 4],
    ];
    return !blocked.some(([network, bits]) => inIpv4Range(address, network, bits));
  }
  if (family === 6) {
    const normalized = address.toLowerCase().split('%')[0];
    // Global unicast only. This excludes loopback, link-local, unique-local, mapped IPv4,
    // documentation and transition ranges, whose routing can reach private IPv4 networks.
    return (
      /^[23]/.test(normalized) &&
      !normalized.startsWith('2001:db8:') &&
      !normalized.startsWith('2002:') &&
      !normalized.startsWith('2001:0000:')
    );
  }
  return false;
}

export function validateWebSourceUrl(input: string): URL {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new WebSourceFetchError('A fonte retornou uma URL inválida.');
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    (url.port && !['80', '443'].includes(url.port)) ||
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local')
  ) {
    throw new WebSourceFetchError('A fonte retornou uma URL não permitida.');
  }
  url.hash = '';
  return url;
}

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

/** Numa passada só: `&amp;lt;` é o texto `&lt;`, e não um `<`. */
function decodeEntities(input: string): string {
  return input.replace(
    /&(?:#(\d+);?|#x([\da-f]+);?|(nbsp|amp|lt|gt|quot|apos);)/gi,
    (_, decimal?: string, hex?: string, name?: string) => {
      if (name) return NAMED_ENTITIES[name.toLowerCase()];
      const code = decimal ? Number(decimal) : parseInt(hex ?? '', 16);
      // um número fora da tabela faria o `fromCodePoint` lançar e a página inteira se perderia
      return code <= 0x10ffff ? String.fromCodePoint(code) : '\uFFFD';
    },
  );
}

/** Converte HTML em texto simples e descarta blocos que não fazem parte do conteúdo editorial. */
export async function extractWebPageText(contentType: string, body: Buffer, url: URL): Promise<string> {
  const mime = contentType.split(';')[0].trim().toLowerCase();
  if (mime === 'application/pdf' || url.pathname.toLowerCase().endsWith('.pdf')) {
    const result = await extractMaterialText(body, 'source.pdf', { maxPages: 20 });
    return result.pages.join('\n\n').slice(0, MAX_TEXT_CHARS);
  }
  if (!['text/html', 'application/xhtml+xml', 'text/plain'].includes(mime)) {
    throw new WebSourceFetchError('A página não é HTML, texto ou PDF.');
  }
  const raw = body.toString('utf8');
  if (mime === 'text/plain') return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT_CHARS);
  return decodeEntities(
    raw
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(
        /<(script|style|noscript|template|svg|canvas|iframe|header|footer|nav)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
        ' ',
      )
      .replace(/<\/(p|div|article|section|h[1-6]|li|br|tr)\s*>/gi, '\n')
      .replace(/<[^>]*>/g, ' '),
  )
    .replace(/[\t\f\v ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_TEXT_CHARS);
}

async function defaultLookup(hostname: string): Promise<ResolvedAddress[]> {
  if (isIP(hostname)) return [{ address: hostname, family: isIP(hostname) }];
  return dnsLookup(hostname, { all: true, verbatim: true });
}

function defaultRequest(url: URL, pinned: ResolvedAddress): Promise<HttpResult> {
  const transport = url.protocol === 'https:' ? httpsRequest : httpRequest;
  return new Promise((resolve, reject) => {
    const req = transport(
      url,
      {
        method: 'GET',
        agent: false,
        headers: {
          Accept: 'text/html,application/xhtml+xml,text/plain,application/pdf;q=0.8',
          'Accept-Encoding': 'identity',
          'User-Agent': 'SecondBrain-Research/1.0',
        },
        lookup: (_hostname, options, callback) => lookupPinnedAddress(pinned, options, callback),
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_RESPONSE_BYTES) {
            req.destroy(new WebSourceFetchError('A página ultrapassou o limite de 2 MB.'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () =>
          resolve({
            status: res.statusCode ?? 0,
            location: res.headers.location,
            contentType: String(res.headers['content-type'] ?? ''),
            body: Buffer.concat(chunks),
          }),
        );
      },
    );
    req.setTimeout(REQUEST_TIMEOUT_MS, () =>
      req.destroy(new WebSourceFetchError('Tempo limite ao ler a página.')),
    );
    req.on('error', reject);
    req.end();
  });
}

const DEFAULT_DEPENDENCIES: WebSourceFetchDependencies = {
  lookup: defaultLookup,
  request: defaultRequest,
};

/**
 * Baixa apenas conteúdo textual, valida cada DNS e redirecionamento, e fixa o IP validado na conexão. O erro leva
 * `finalUrl`, a última página alcançada: o link serve ao leitor mesmo quando o servidor não consegue lê-lo.
 */
export async function fetchWebPageText(
  input: string,
  dependencies: WebSourceFetchDependencies = DEFAULT_DEPENDENCIES,
): Promise<{ finalUrl: string; text: string }> {
  const reached: { finalUrl?: string } = {};
  try {
    return await followAndRead(validateWebSourceUrl(input), dependencies, reached);
  } catch (error) {
    throw error instanceof Error ? Object.assign(error, reached) : error;
  }
}

async function followAndRead(
  start: URL,
  dependencies: WebSourceFetchDependencies,
  reached: { finalUrl?: string },
): Promise<{ finalUrl: string; text: string }> {
  let url = start;
  for (let redirects = 0; ; redirects++) {
    const hostname = url.hostname.replace(/^\[|\]$/g, '');
    const addresses = await dependencies.lookup(hostname);
    if (!addresses.length || addresses.some(({ address }) => !isPublicWebAddress(address))) {
      throw new WebSourceFetchError('A fonte aponta para um endereço de rede privado ou reservado.');
    }
    if (redirects > 0) reached.finalUrl = url.toString();
    const response = await dependencies.request(url, addresses[0]);
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      if (!response.location || redirects >= MAX_REDIRECTS) {
        throw new WebSourceFetchError('A fonte tem redirecionamento inválido ou excessivo.');
      }
      url = validateWebSourceUrl(new URL(response.location, url).toString());
      continue;
    }
    if (response.status < 200 || response.status >= 300) {
      throw new WebSourceFetchError(`A fonte respondeu com HTTP ${response.status}.`);
    }
    if (response.body.length > MAX_RESPONSE_BYTES) {
      throw new WebSourceFetchError('A página ultrapassou o limite de 2 MB.');
    }
    const text = await extractWebPageText(response.contentType, response.body, url);
    if (text.length < 100)
      throw new WebSourceFetchError('A página não tem texto suficiente para indexar.');
    return { finalUrl: url.toString(), text };
  }
}
