import type { IncomingHttpHeaders } from 'node:http';
import type { OutsideKeyKind } from './outside-key.schema';
import type { OutsideAccess } from './outside-keys.service';

/** O que identifica a sessão: os cabeçalhos, que tanto o pedido HTTP quanto a conexão do socket têm. */
export interface SessionSource {
  headers: IncomingHttpHeaders;
}

/** Descobre de quem é o pedido (ADR-025). Quem implementa é o `AuthService`, pelo cookie da sessão. */
export abstract class SessionResolver {
  /** O id do usuário da sessão, ou `null` quando não há sessão válida. */
  abstract resolve(source: SessionSource): Promise<string | null>;

  /** O dono da credencial de aparelho do pedido, ou `null`. Só vale nas rotas `@GuardianDevice()`. */
  abstract resolveDevice(source: SessionSource): Promise<string | null>;

  /** O que a chave de fora do pedido permite, ou `null`. Só vale nas rotas `@OutsideKeyRoute()`. */
  abstract resolveOutside(source: SessionSource, kind: OutsideKeyKind): Promise<OutsideAccess | null>;
}
