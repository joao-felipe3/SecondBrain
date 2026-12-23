import { existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import * as express from 'express';
import type { NextFunction, Request, Response } from 'express';

/** Endereço da API quando o Backend entrega também o site. */
const API_PREFIX = /^\/api(?=[/?]|$)/i;
const HASHED = `${join('/', '_nuxt', '/')}`;
const YEAR = 'public, max-age=31536000, immutable';
const DAY = 'public, max-age=86400';

function cacheFor(file: string): string {
  // o nome muda junto com o conteúdo
  if (file.includes(HASHED)) return YEAR;
  // a página e o service worker apontam para os arquivos da versão atual
  return /\.(html|json|js)$/i.test(file) ? 'no-cache' : DAY;
}

/**
 * Na nuvem, um processo só entrega o site pronto (`nuxt generate`) e a API: `/api/...` vai para as rotas, sem o
 * prefixo, e o resto é o site. Assim o cookie da sessão vale para os dois, e não é preciso outro servidor. O endereço
 * `/tasks` é a página, e `/api/tasks`, a rota.
 */
export function serveSite(app: NestExpressApplication, dir: string): void {
  const root = resolve(dir);
  const shell = join(root, '200.html');
  if (!existsSync(shell)) throw new Error(`SITE_DIR não tem o site pronto (falta 200.html): ${root}`);

  const files = express.static(root, {
    redirect: false,
    index: false,
    setHeaders: (response, file) => response.setHeader('Cache-Control', cacheFor(file)),
  });

  app.use((request: Request, response: Response, next: NextFunction) => {
    if (API_PREFIX.test(request.url)) {
      const rest = request.url.replace(API_PREFIX, '');
      request.url = rest.startsWith('/') ? rest : `/${rest}`;
      return next();
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return response.status(404).json({ statusCode: 404, message: 'Não encontrado.' });
    }
    // a API fecha tudo no CSP dela; o site precisa dos próprios scripts e das fontes
    response.setHeader(
      'Content-Security-Policy',
      "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
    );
    files(request, response, (error?: unknown) => {
      if (error) return next(error);
      if (extname(request.path)) return response.status(404).type('text').send('Não encontrado.');
      // qualquer página é a mesma casca: quem monta a tela é o navegador
      response.setHeader('Cache-Control', 'no-cache');
      return response.sendFile(shell);
    });
  });
}
