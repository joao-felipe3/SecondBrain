import type { NextFunction, Request, Response } from 'express';

/** A hospedagem corta o pedido sem nenhum byte de resposta em 30 s, e depois a cada 55 s de silêncio. */
export const FIRST_BYTE_MS = 20_000;

/**
 * Um pedido à IA pode demorar mais do que a hospedagem espera. Sem isto, ela responde erro enquanto o Backend termina, e a
 * pessoa repete um pedido que já foi pago. Passado o tempo, a resposta começa com espaços, que o JSON ignora, até o
 * resultado ficar pronto.
 *
 * Nessa hora o código de sucesso já foi: um erro que venha depois vai no corpo, em `lateError`, e o `callServer` do Frontend o
 * transforma de volta em erro.
 */
export function keepSlowResponses(everyMs = FIRST_BYTE_MS) {
  return (_request: Request, response: Response, next: NextFunction) => {
    let started = false;
    let writing = false;
    const json = response.json.bind(response);
    const send = response.send.bind(response);
    const end = response.end.bind(response);

    const finish = (body: unknown): Response => {
      started = false;
      clearInterval(timer);
      const failed = response.statusCode >= 400;
      end(JSON.stringify(failed ? { lateError: body } : (body ?? null)));
      return response;
    };
    const writeSpace = () => {
      response.write(' ');
      // a compressão segura o que é pequeno
      response.flush?.();
    };
    const begin = () => {
      // o 204 não teria corpo onde contar um erro
      if (response.statusCode === 204) response.statusCode = 200;
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.setHeader('Cache-Control', 'no-store');
      writeSpace();
      started = true;
      // para o Nest a resposta ainda não saiu: senão, ao tratar um erro, ele a encerraria sem dizer qual foi
      Object.defineProperty(response, 'headersSent', { get: () => writing || !started });
    };

    const timer = setInterval(() => {
      if (started) {
        writing = true;
        writeSpace();
        writing = false;
      } else if (response.headersSent) {
        // aviso ao vivo, arquivo ou resposta já a caminho: não é com este código
        clearInterval(timer);
      } else begin();
    }, everyMs);
    response.once('close', () => clearInterval(timer));

    response.json = (body: unknown) => (started ? finish(body) : json(body));
    response.send = (body?: unknown) => (started ? finish(body) : send(body));
    // quem encerra sem passar pelos dois acima desistiu da resposta: melhor cair do que parecer que deu certo
    response.end = ((...args: Parameters<Response['end']>) =>
      started ? response.destroy() : end(...args)) as Response['end'];
    next();
  };
}
