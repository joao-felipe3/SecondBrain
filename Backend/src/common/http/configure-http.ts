import type { NestExpressApplication } from '@nestjs/platform-express';
import * as compression from 'compression';
import * as express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { envNumber, envString } from '../../config/env';
import { authRequired } from '../../shared/auth/auth-required';
import { corsOptions } from '../config/cors.config';
import { keepSlowResponses } from './keep-slow-responses';
import { refuseOperators } from './refuse-operators';
import { noteServerErrors } from './server-errors';
import { serveSite } from './site';

/** Tamanho máximo do corpo fora das rotas em lote. O material enviado como arquivo tem limite próprio. */
export const BODY_LIMIT = '1mb';
/** Rotas que recebem muitas tarefas ou a WBS inteira de uma vez. */
const BULK_ROUTES =
  /^\/(tasks\/bulk|projects\/[^/]+\/(save-wbs|wbs\/[^/]+|waves\/[^/]+\/commit-tasks|agent\/runs\/[^/]+\/approve))\/?$/i;

export const DEFAULT_REQUESTS_PER_MINUTE = 600;
const WINDOW_MS = 60_000;

function bodyParsers() {
  const keepRaw = (request: Request & { rawBody?: Buffer }, _response: unknown, raw: Buffer) => {
    // a assinatura do webhook do GitHub é conferida sobre os bytes originais
    request.rawBody = raw;
  };
  const small = express.json({ limit: BODY_LIMIT, verify: keepRaw });
  const bulk = express.json({ limit: envString('BODY_LIMIT') ?? '10mb', verify: keepRaw });
  return (request: Request, response: Response, next: NextFunction) =>
    (BULK_ROUTES.test(request.path) ? bulk : small)(request, response, next);
}

function securityHeaders() {
  return (_request: Request, response: Response, next: NextFunction) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    if (authRequired()) {
      // no computador não: a página do Swagger precisa dos próprios scripts, e não há HTTPS
      response.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
      response.setHeader('Strict-Transport-Security', 'max-age=31536000');
    }
    next();
  };
}

/**
 * Limite geral por endereço, com a sessão exigida (na nuvem). É folgado de propósito: segura robô e laço infinito, não o
 * uso normal, que abre com umas 30 buscas. Em memória, porque o app roda num processo só.
 */
export function requestLimiter(now: () => number = Date.now) {
  let windowStart = now();
  let counts = new Map<string, number>();
  return (request: Request, response: Response, next: NextFunction) => {
    if (!authRequired()) return next();
    const time = now();
    if (time - windowStart >= WINDOW_MS) {
      windowStart = time;
      counts = new Map();
    }
    const configured = envNumber('REQUESTS_PER_MINUTE') ?? 0;
    const limit = configured > 0 ? configured : DEFAULT_REQUESTS_PER_MINUTE;
    const address = request.ip ?? 'desconhecido';
    const count = (counts.get(address) ?? 0) + 1;
    counts.set(address, count);
    if (count <= limit) return next();
    response
      .status(429)
      .setHeader('Retry-After', String(Math.ceil((windowStart + WINDOW_MS - time) / 1000)))
      .json({
        statusCode: 429,
        error: 'Too Many Requests',
        message: 'Pedidos demais. Espere um minuto.',
      });
  };
}

/** O proxy da hospedagem reaproveita a conexão por até 90 s; se ela fechasse antes daqui, um pedido cairia no meio. */
const PROXY_KEEP_ALIVE_MS = 95_000;

/** O Heroku também atende sem HTTPS, e ali a senha iria aberta. Sem o cabeçalho, o pedido é da própria máquina. */
function httpsOnly() {
  return (request: Request, response: Response, next: NextFunction) => {
    if (request.get('x-forwarded-proto') !== 'http') return next();
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return response.status(403).json({ statusCode: 403, message: 'Use https.' });
    }
    response.redirect(301, `https://${request.get('host')}${request.originalUrl}`);
  };
}

/** O que só faz falta com um proxy na frente, ou seja, na nuvem. */
function behindProxy(app: NestExpressApplication, hops: number): void {
  // sem isto todos os acessos parecem vir do mesmo endereço, e os limites seriam um só para todos
  app.set('trust proxy', hops);
  app.getHttpServer().keepAliveTimeout = PROXY_KEEP_ALIVE_MS;
  app.use(httpsOnly());
  // o Heroku não comprime. Os avisos ao vivo ficam de fora: a compressão os seguraria
  app.use(
    compression({
      filter: (request, response) =>
        !String(response.getHeader('Content-Type')).startsWith('text/event-stream') &&
        compression.filter(request, response),
    }),
  );
  app.use(keepSlowResponses());
}

/** Tudo o que vem antes das rotas. O app precisa ser criado com `bodyParser: false`. */
export function configureHttp(app: NestExpressApplication): void {
  app.disable('x-powered-by');
  app.use(noteServerErrors());
  const hops = envNumber('TRUST_PROXY_HOPS') ?? 0;
  if (hops > 0) behindProxy(app, hops);
  app.use(securityHeaders());
  const site = envString('SITE_DIR');
  if (site) serveSite(app, site);
  // antes do limite: o navegador só lê a recusa se ela vier com os cabeçalhos do CORS
  app.enableCors(corsOptions);
  app.use(requestLimiter());
  app.use(bodyParsers());
  app.use(express.urlencoded({ extended: true, limit: BODY_LIMIT }));
  app.use(refuseOperators());
}
