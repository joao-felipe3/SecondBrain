import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { envString } from '../../config/env';

const LOCAL_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3001',
  'http://localhost:8080',
];

/**
 * Sites que podem ler a API no navegador. `CORS_ORIGINS` (separados por vírgula) substitui a lista do computador. A
 * comparação é exata: `*` não vale, porque os pedidos levam o cookie da sessão.
 */
export function allowedOrigins(): string[] {
  const raw = envString('CORS_ORIGINS');
  if (!raw) return LOCAL_ORIGINS;
  return raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export const corsOptions = {
  // lida a cada pedido: o gateway do combate usa esta opção antes de o `.env` ser carregado
  origin: (origin: string | undefined, done: (error: Error | null, allow?: boolean) => void) =>
    done(null, origin !== undefined && allowedOrigins().includes(origin)),
  credentials: true,
  // x-client-id: a aba que gravou, para ela não buscar de novo o que acabou de mudar (Onda C)
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Client-Id'],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  maxAge: 3600,
} satisfies CorsOptions;
