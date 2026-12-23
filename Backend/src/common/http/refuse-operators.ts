import type { NextFunction, Request, Response } from 'express';

/** `$ne`, `$where` e afins mudam uma consulta do MongoDB; `__proto__` muda os objetos do próprio programa. */
const isForbidden = (key: string) => key.startsWith('$') || key === '__proto__';

export function hasOperator(value: unknown): boolean {
  const pending: unknown[] = [value];
  while (pending.length > 0) {
    const current = pending.pop();
    if (!current || typeof current !== 'object') continue;
    for (const [key, child] of Object.entries(current)) {
      if (isForbidden(key)) return true;
      pending.push(child);
    }
  }
  return false;
}

/**
 * Recusa operador do banco vindo de fora, em qualquer nível. Várias rotas recebem o corpo sem conferir os tipos: sem
 * isto, `{"id": {"$ne": null}}` no lugar de um texto poderia alcançar outros registros. Vem depois de ler o corpo.
 */
export function refuseOperators() {
  return (request: Request, response: Response, next: NextFunction) => {
    if (!hasOperator(request.body) && !hasOperator(request.query)) return next();
    response
      .status(400)
      .json({ statusCode: 400, error: 'Bad Request', message: 'O pedido tem um campo não permitido.' });
  };
}
