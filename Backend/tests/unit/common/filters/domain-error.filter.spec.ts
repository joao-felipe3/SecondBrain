import { ArgumentsHost } from '@nestjs/common';
import { DomainErrorFilter } from '@src/common/filters/domain-error.filter';
import {
  AiRateLimitError,
  AiUnavailableError,
  ConflictError,
  DomainError,
  InvalidInputError,
  NotFoundError,
} from '@src/shared/errors';

function respond(error: DomainError) {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status }) }),
  } as unknown as ArgumentsHost;
  new DomainErrorFilter().catch(error, host);
  return {
    status: status.mock.calls[0][0] as number,
    body: json.mock.calls[0][0] as Record<string, unknown>,
  };
}

describe('DomainErrorFilter (Fase 7, B-07)', () => {
  it.each([
    [new NotFoundError('Tarefa não encontrada'), 404, 'Not Found'],
    [new InvalidInputError('Estimativas inválidas'), 400, 'Bad Request'],
    [new ConflictError('Já existe'), 409, 'Conflict'],
    [new AiUnavailableError('A IA não respondeu'), 502, 'Bad Gateway'],
  ])('%s vira %i com a mensagem', (error, statusCode, label) => {
    expect(respond(error)).toEqual({
      status: statusCode,
      body: { statusCode, error: label, message: error.message },
    });
  });

  it('limite da IA vira 429 com o que o Frontend usa para explicar a espera', () => {
    const { status, body } = respond(
      new AiRateLimitError('quota', { retryAfterMs: 5000, isQuotaExceeded: true, model: 'gemini-x' }),
    );
    expect(status).toBe(429);
    expect(body).toEqual({
      statusCode: 429,
      error: 'Too Many Requests',
      message: 'Limite/Quota do Gemini atingido. Tente novamente mais tarde ou aumente a quota/billing.',
      code: 'RATE_LIMIT',
      isQuotaExceeded: true,
      retryAfterMs: 5000,
      model: 'gemini-x',
    });
  });

  it('o erro do domínio continua sendo Error e guarda o nome da classe', () => {
    const error = new NotFoundError('x');
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('NotFoundError');
    expect(new AiRateLimitError('y').code).toBe('RATE_LIMIT');
  });
});
