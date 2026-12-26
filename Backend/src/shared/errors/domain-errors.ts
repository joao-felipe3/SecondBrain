/**
 * Erros do domínio (Fase 7, B-07). Os serviços lançam estas classes, que não sabem nada de HTTP; o
 * `DomainErrorFilter` traduz cada tipo no status certo. Assim nenhum controller precisa ler o texto da mensagem para
 * decidir entre 404 e 400 (o `message.includes(...)` de antes).
 */
export type DomainErrorKind =
  'not_found' | 'invalid_input' | 'conflict' | 'ai_rate_limited' | 'ai_unavailable';

export abstract class DomainError extends Error {
  abstract readonly kind: DomainErrorKind;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** O que foi pedido não existe (vira 404). */
export class NotFoundError extends DomainError {
  readonly kind = 'not_found' as const;
}

/** O pedido fere uma regra do domínio, por exemplo uma estimativa PERT fora de ordem (vira 400). */
export class InvalidInputError extends DomainError {
  readonly kind = 'invalid_input' as const;
}

/** O pedido conflita com o estado atual, por exemplo um registro repetido (vira 409). */
export class ConflictError extends DomainError {
  readonly kind = 'conflict' as const;
}

/**
 * A IA recusou por limite de uso ou quota (vira 429, com o tempo de espera quando se sabe). Mantém `code: 'RATE_LIMIT'`
 * porque quem já tratava o erro antigo (ex.: o Plano do dia) olha esse campo.
 */
export class AiRateLimitError extends DomainError {
  readonly kind = 'ai_rate_limited' as const;
  readonly code = 'RATE_LIMIT' as const;

  constructor(
    message: string,
    readonly details: { retryAfterMs?: number; isQuotaExceeded?: boolean; model?: string } = {},
  ) {
    super(message);
  }

  get retryAfterMs(): number | undefined {
    return this.details.retryAfterMs;
  }

  get isQuotaExceeded(): boolean {
    return Boolean(this.details.isQuotaExceeded);
  }

  get model(): string | undefined {
    return this.details.model;
  }
}

/** A IA não respondeu, ou respondeu algo sem uso (vira 502). O app está bem: o aviso de queda não conta. */
export class AiUnavailableError extends DomainError {
  readonly kind = 'ai_unavailable' as const;
}

/** O teto diário de gasto com IA foi atingido (vira 429). O modelo grátis e as regras locais continuam. */
export class AiBudgetError extends DomainError {
  readonly kind = 'ai_rate_limited' as const;
  readonly code = 'DAILY_BUDGET' as const;

  constructor(readonly limitUsd: number) {
    super(
      limitUsd > 0
        ? 'O limite de gasto com IA de hoje foi atingido. A IA paga volta amanhã.'
        : 'A IA paga está desligada nas configurações do servidor.',
    );
  }
}
