import type { IncomingHttpHeaders } from 'node:http';

/** O que identifica a sessão: os cabeçalhos, que tanto o pedido HTTP quanto a conexão do socket têm. */
export interface SessionSource {
  headers: IncomingHttpHeaders;
}

/** Descobre de quem é o pedido (ADR-025). Quem implementa é o `AuthService`, pelo cookie da sessão. */
export abstract class SessionResolver {
  /** O id do usuário da sessão, ou `null` quando não há sessão válida. */
  abstract resolve(source: SessionSource): Promise<string | null>;
}
