import { Injectable } from '@nestjs/common';

export const FREE_ATTEMPTS = 5;
export const FIRST_WAIT_MS = 30_000;
export const MAX_WAIT_MS = 15 * 60_000;
const FORGET_MS = 60 * 60_000;

/**
 * Espera crescente no login, por endereço: cinco erros livres, depois 30 s, 1 min, 2 min… até 15 min. Fica em memória
 * porque o app roda num processo só; reiniciar zera a conta.
 */
@Injectable()
export class LoginThrottle {
  private readonly attempts = new Map<string, { count: number; last: number }>();

  /** Pode tentar agora? A tentativa conta já aqui, antes de conferir a senha, para pedidos em paralelo não passarem. */
  take(key: string, now = Date.now()): boolean {
    for (const [other, entry] of this.attempts) {
      if (now - entry.last > FORGET_MS) this.attempts.delete(other);
    }
    const entry = this.attempts.get(key) ?? { count: 0, last: 0 };
    const extra = entry.count - FREE_ATTEMPTS;
    const wait = extra < 0 ? 0 : Math.min(MAX_WAIT_MS, FIRST_WAIT_MS * 2 ** extra);
    if (now - entry.last < wait) return false;
    this.attempts.set(key, { count: entry.count + 1, last: now });
    return true;
  }

  clear(key: string): void {
    this.attempts.delete(key);
  }
}
