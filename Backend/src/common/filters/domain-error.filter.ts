import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { AiBudgetError, AiRateLimitError, DomainError, DomainErrorKind } from '../../shared/errors';

const STATUS: Record<DomainErrorKind, { status: HttpStatus; error: string }> = {
  not_found: { status: HttpStatus.NOT_FOUND, error: 'Not Found' },
  invalid_input: { status: HttpStatus.BAD_REQUEST, error: 'Bad Request' },
  conflict: { status: HttpStatus.CONFLICT, error: 'Conflict' },
  ai_rate_limited: { status: HttpStatus.TOO_MANY_REQUESTS, error: 'Too Many Requests' },
  ai_unavailable: { status: HttpStatus.BAD_GATEWAY, error: 'Bad Gateway' },
};

/**
 * Traduz os erros do domínio (`shared/errors`) em resposta HTTP, no mesmo formato das exceções do Nest
 * (`statusCode`, `error`, `message`). O limite da IA leva também o que o Frontend usa para explicar a espera
 * (`code`, `isQuotaExceeded`, `retryAfterMs`, `model`), igual ao 429 que o controller de ondas montava à mão.
 */
@Catch(DomainError)
export class DomainErrorFilter implements ExceptionFilter {
  catch(error: DomainError, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const { status, error: label } = STATUS[error.kind];
    response.status(status).json({ statusCode: status, error: label, ...bodyOf(error) });
  }
}

/** Corpo da resposta de cada erro; exportado para os testes. */
export function bodyOf(error: DomainError): Record<string, unknown> {
  if (error instanceof AiRateLimitError) {
    const retryAfterMs = Number(error.retryAfterMs);
    return {
      message: error.isQuotaExceeded
        ? 'Limite/Quota do Gemini atingido. Tente novamente mais tarde ou aumente a quota/billing.'
        : 'Rate limit do Gemini. Aguarde e tente novamente.',
      code: error.code,
      isQuotaExceeded: error.isQuotaExceeded,
      retryAfterMs: Number.isFinite(retryAfterMs) ? retryAfterMs : undefined,
      model: error.model,
    };
  }
  if (error instanceof AiBudgetError) return { message: error.message, code: error.code };
  return { message: error.message };
}
