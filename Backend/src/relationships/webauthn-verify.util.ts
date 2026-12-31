import { createHash, createPublicKey, timingSafeEqual, verify } from 'node:crypto';

export interface WebAuthnAssertionInput {
  publicKeySpkiBase64Url: string;
  expectedChallenge: string;
  clientDataJsonBase64Url: string;
  authenticatorDataBase64Url: string;
  signatureBase64Url: string;
  previousSignCount?: number;
}

export type WebAuthnVerificationResult =
  { valid: true; signCount: number } | { valid: false; reason: string };

const FLAG_USER_PRESENT = 0x01;
const FLAG_USER_VERIFIED = 0x04;
const MIN_AUTH_DATA_BYTES = 37;

function decodeBase64Url(raw: string): Buffer | null {
  const clean = raw.trim();
  if (!clean || !/^[A-Za-z0-9_-]+$/.test(clean)) return null;
  try {
    return Buffer.from(clean, 'base64url');
  } catch {
    return null;
  }
}

/** Valida que a chave pública enviada no cadastro WebAuthn é uma chave SPKI DER válida (ES256/RS256). */
export function validateSpkiPublicKey(publicKeySpkiBase64Url: string): boolean {
  const der = decodeBase64Url(publicKeySpkiBase64Url);
  if (!der || der.length < 32 || der.length > 2048) return false;
  try {
    const key = createPublicKey({ key: der, format: 'der', type: 'spki' });
    return key.type === 'public' && (key.asymmetricKeyType === 'ec' || key.asymmetricKeyType === 'rsa');
  } catch {
    return false;
  }
}

function timingSafeEqualStrings(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

/**
 * Verificação criptográfica FIDO2/WebAuthn no servidor (Fase 20 — Item 40, Bloco C):
 * valida clientDataJSON (type + challenge), flags UP+UV do authenticatorData,
 * monotonicidade de signCount e assinatura criptográfica contra a chave pública SPKI registrada.
 */
export function verifyWebAuthnAssertion(input: WebAuthnAssertionInput): WebAuthnVerificationResult {
  const spkiDer = decodeBase64Url(input.publicKeySpkiBase64Url);
  const clientDataBuf = decodeBase64Url(input.clientDataJsonBase64Url);
  const authDataBuf = decodeBase64Url(input.authenticatorDataBase64Url);
  const sigBuf = decodeBase64Url(input.signatureBase64Url);

  if (!spkiDer || !clientDataBuf || !authDataBuf || !sigBuf) {
    return { valid: false, reason: 'Payload biométrico malformado.' };
  }
  if (authDataBuf.length < MIN_AUTH_DATA_BYTES) {
    return { valid: false, reason: 'authenticatorData inválido.' };
  }

  let clientData: { type?: unknown; challenge?: unknown };
  try {
    clientData = JSON.parse(clientDataBuf.toString('utf8')) as { type?: unknown; challenge?: unknown };
  } catch {
    return { valid: false, reason: 'clientDataJSON inválido.' };
  }

  if (clientData.type !== 'webauthn.get' || typeof clientData.challenge !== 'string') {
    return { valid: false, reason: 'Tipo de asserção WebAuthn inválido.' };
  }

  const expectedB64Url = Buffer.from(input.expectedChallenge.trim(), 'utf8').toString('base64url');
  if (!timingSafeEqualStrings(clientData.challenge, expectedB64Url)) {
    return { valid: false, reason: 'Desafio biométrico não confere.' };
  }

  const flags = authDataBuf[32];
  if ((flags & FLAG_USER_PRESENT) === 0 || (flags & FLAG_USER_VERIFIED) === 0) {
    return { valid: false, reason: 'Verificação biométrica do usuário (UP/UV) não confirmada.' };
  }

  const signCount = authDataBuf.readUInt32BE(33);
  const prevCount = input.previousSignCount ?? 0;
  if (signCount > 0 && prevCount > 0 && signCount <= prevCount) {
    return { valid: false, reason: 'Contador da credencial biométrica fora de ordem.' };
  }

  try {
    const publicKey = createPublicKey({ key: spkiDer, format: 'der', type: 'spki' });
    const clientDataHash = createHash('sha256').update(clientDataBuf).digest();
    const signedData = Buffer.concat([authDataBuf, clientDataHash]);
    const ok = verify('sha256', signedData, publicKey, sigBuf);
    if (!ok) return { valid: false, reason: 'Assinatura biométrica inválida.' };
    return { valid: true, signCount };
  } catch {
    return { valid: false, reason: 'Falha ao verificar chave pública biométrica.' };
  }
}
