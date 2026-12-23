import type { CookieOptions } from 'express';
import type { SessionSource } from './session-resolver';

export const SESSION_COOKIE = 'sb_session';
export const SESSION_DAYS = 30;
export const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;

/**
 * `Secure` vale também no computador: o navegador trata `http://localhost` como seguro. `Lax` impede que outro site
 * mande gravações com o cookie.
 */
export const SESSION_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: '/',
};

export function sessionTokenOf(request: SessionSource): string | null {
  for (const part of (request.headers.cookie ?? '').split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === SESSION_COOKIE) return part.slice(at + 1).trim() || null;
  }
  return null;
}
