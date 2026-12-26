import type { NextFunction, Request, Response } from 'express';

/** Só para contar uma sequência de erros: além disso, o aviso seria o mesmo. */
const KEPT = 100;
const recent: { at: number; route: string }[] = [];

/** Anota os erros inesperados (500). O que o app recusa de propósito e a IA fora do ar respondem com outros códigos. */
export function noteServerErrors() {
  return (request: Request, response: Response, next: NextFunction) => {
    response.once('finish', () => {
      if (response.statusCode !== 500) return;
      const { path = '(sem rota)' } = (request.route ?? {}) as { path?: string };
      recent.push({ at: Date.now(), route: `${request.method} ${path}` });
      if (recent.length > KEPT) recent.shift();
    });
    next();
  };
}

/** As rotas que falharam desde essa hora, sem o que a pessoa enviou: `GET /tasks/:id`. */
export function serverErrorsSince(since: number): string[] {
  return recent.filter(({ at }) => at >= since).map(({ route }) => route);
}
