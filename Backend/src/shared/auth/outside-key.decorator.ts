import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { OutsideKeyKind } from './outside-key.schema';
import type { OutsideAccess } from './outside-keys.service';

export const OUTSIDE_KEY = 'auth:outside-key';

/**
 * Rota de fora (ADR-040): só abre com uma chave deste tipo, mesmo no computador, onde a API não pede sessão. Sem isso,
 * cancelar a chave não teria efeito no uso local.
 */
export const OutsideKeyRoute = (kind: OutsideKeyKind) => SetMetadata(OUTSIDE_KEY, kind);

/** O que a chave do pedido permite. */
export const Outside = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<{ outside: OutsideAccess }>().outside,
);
