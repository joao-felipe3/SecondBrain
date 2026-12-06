/**
 * Usuário de tudo enquanto não há login (B-06 e P-03 da Fase 7). Antes o texto `'default-user'` aparecia solto em
 * vários serviços e controllers; agora todos leem daqui, e o login muda um lugar só. Espelha o `DEFAULT_USER_ID` do
 * Frontend.
 */
export const DEFAULT_USER_ID = 'default-user';

/** O `userId` informado, sem espaços, ou o usuário padrão quando vier vazio. */
export function userIdOr(value: unknown): string {
  const text = typeof value === 'string' ? value.trim() : '';
  return text || DEFAULT_USER_ID;
}
