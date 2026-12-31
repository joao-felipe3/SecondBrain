const BIOMETRIC_STORAGE_KEY = 'secondbrain:vault:bio:v1';

export interface StoredBiometricHandle {
  credentialId: string;
  biometricSecret: string;
}

export function readLocalBiometric(): StoredBiometricHandle | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(BIOMETRIC_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredBiometricHandle>;
    if (parsed.credentialId && parsed.biometricSecret) {
      return { credentialId: parsed.credentialId, biometricSecret: parsed.biometricSecret };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeLocalBiometric(handle: StoredBiometricHandle | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!handle) window.localStorage.removeItem(BIOMETRIC_STORAGE_KEY);
    else window.localStorage.setItem(BIOMETRIC_STORAGE_KEY, JSON.stringify(handle));
  } catch {
    // Storage indisponível: biometria local simplesmente não fica salva.
  }
}

function toBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(raw: string): Uint8Array {
  const padded = raw.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export async function createPlatformBiometricCredential(): Promise<string> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential || !navigator.credentials) {
    throw new Error('Este navegador ou aparelho não suporta desbloqueio biométrico WebAuthn.');
  }
  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);
  const userIdBytes = new Uint8Array(16);
  crypto.getRandomValues(userIdBytes);
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: 'SecondBrain · Quarto Privado' },
      user: { id: userIdBytes, name: 'diario-privado', displayName: 'Diário Trancado' },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
      },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error('Cadastro biométrico cancelado.');
  return toBase64Url(cred.rawId);
}

export async function verifyPlatformBiometric(credentialId: string): Promise<void> {
  if (typeof window === 'undefined' || !navigator.credentials) {
    throw new Error('Biometria indisponível neste aparelho. Use sua senha do Diário.');
  }
  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [{ id: fromBase64Url(credentialId).buffer as ArrayBuffer, type: 'public-key' }],
      userVerification: 'required',
      timeout: 60_000,
    },
  });
  if (!assertion) throw new Error('Verificação biométrica cancelada.');
}
