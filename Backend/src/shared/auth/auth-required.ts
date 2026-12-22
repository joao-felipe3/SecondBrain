import { envString } from '../../config/env';

const OFF_VALUES = new Set(['0', 'false', 'no', 'off']);

/**
 * A API exige sessão? Desligado por padrão, para o uso no computador seguir como está; na nuvem, sempre ligado.
 * Qualquer texto que não seja um "desligado" conhecido liga: um erro de digitação fecha a API, nunca a abre.
 */
export function authRequired(): boolean {
  const raw = envString('AUTH_REQUIRED');
  return raw !== undefined && !OFF_VALUES.has(raw.toLowerCase());
}
