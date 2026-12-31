import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt } from 'node:crypto';
import type { EncryptedEnvelope, WrappedDekEnvelope } from './relationships.types';

const DEK_BYTES = 32;
const IV_BYTES = 12;
const SALT_BYTES = 16;
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function scryptOptions(): { N: number; r: number; p: number; maxmem: number } {
  // Em testes unitários usa N=2^14 para manter a suíte ágil; em dev/prod usa N=2^16.
  const cost = process.env.NODE_ENV === 'test' ? 1 << 14 : 1 << 16;
  return { N: cost, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
}

export function generateDek(): Buffer {
  return randomBytes(DEK_BYTES);
}

export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/**
 * Gera código de recuperação único de 16 caracteres (`XXXX-XXXX-XXXX-XXXX`),
 * exibido uma única vez na criação do Diário Trancado (Item 40).
 */
export function generateRecoveryCode(): string {
  const bytes = randomBytes(16);
  const chars: string[] = [];
  for (let i = 0; i < 16; i += 1) {
    chars.push(RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length]);
  }
  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}-${chars.slice(12, 16).join('')}`;
}

export function normalizeRecoveryCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function deriveWrappingKey(secret: string, saltHex: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(secret, Buffer.from(saltHex, 'hex'), DEK_BYTES, scryptOptions(), (err, derived) =>
      err ? reject(err) : resolve(derived),
    );
  });
}

export async function wrapDek(dek: Buffer, secret: string): Promise<WrappedDekEnvelope> {
  const salt = randomBytes(SALT_BYTES).toString('hex');
  const iv = randomBytes(IV_BYTES);
  const wrappingKey = await deriveWrappingKey(secret, salt);
  const cipher = createCipheriv('aes-256-gcm', wrappingKey, iv);
  const encrypted = Buffer.concat([cipher.update(dek), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    v: 1,
    salt,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
  };
}

export async function unwrapDek(envelope: WrappedDekEnvelope, secret: string): Promise<Buffer | null> {
  try {
    const wrappingKey = await deriveWrappingKey(secret, envelope.salt);
    const decipher = createDecipheriv('aes-256-gcm', wrappingKey, Buffer.from(envelope.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(envelope.data, 'base64')), decipher.final()]);
  } catch {
    return null;
  }
}

export function encryptPayload<T>(dek: Buffer, payload: T): EncryptedEnvelope {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', dek, iv);
  const plain = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  return {
    v: 1,
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: encrypted.toString('base64'),
  };
}

export function decryptPayload<T>(dek: Buffer, envelope: EncryptedEnvelope): T {
  const decipher = createDecipheriv('aes-256-gcm', dek, Buffer.from(envelope.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
  const plain = Buffer.concat([decipher.update(Buffer.from(envelope.data, 'base64')), decipher.final()]);
  return JSON.parse(plain.toString('utf8')) as T;
}
