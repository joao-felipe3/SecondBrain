import { Injectable } from '@nestjs/common';
import type { Request } from 'express';

/** Descobre de quem é o pedido. É o que o login implementa (ADR-025). */
export abstract class SessionResolver {
  /** O id do usuário da sessão, ou `null` quando não há sessão válida. */
  abstract resolve(request: Request): Promise<string | null>;
}

/** Enquanto o login não existe, ninguém tem sessão: ligar `AUTH_REQUIRED` fecha tudo o que não é público. */
@Injectable()
export class NoSessionResolver extends SessionResolver {
  resolve(): Promise<string | null> {
    return Promise.resolve(null);
  }
}
