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

/** Variáveis que as hospedagens criam sozinhas (Render, Railway, Fly, Cloud Run e App Service, Heroku). */
const CLOUD_MARKERS = [
  'RENDER',
  'RAILWAY_ENVIRONMENT',
  'FLY_APP_NAME',
  'K_SERVICE',
  'WEBSITE_SITE_NAME',
  'DYNO',
];

/** Se o ambiente é a nuvem, a API só sobe com a sessão exigida: aberta, qualquer um leria tudo. */
export function assertAuthInCloud(): void {
  if (authRequired()) return;
  if (envString('NODE_ENV') === 'production' || CLOUD_MARKERS.some((name) => envString(name))) {
    throw new Error('Na nuvem a API só sobe com AUTH_REQUIRED=true.');
  }
}
