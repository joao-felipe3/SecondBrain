import type { Request } from 'express';

/** Descobre de quem é o pedido (ADR-025). Quem implementa é o `AuthService`, pelo cookie da sessão. */
export abstract class SessionResolver {
  /** O id do usuário da sessão, ou `null` quando não há sessão válida. */
  abstract resolve(request: Request): Promise<string | null>;
}
