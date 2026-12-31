const BIOMETRIC_CREDENTIAL_KEY = 'secondbrain:vault:credential-id:v1';

export interface BiometricRegistrationData {
  credentialId: string;
  publicKeySpki: string;
}

export interface BiometricAssertionData {
  authenticatorData: string;
  clientDataJSON: string;
  signature: string;
}

/** Guarda apenas o identificador público da credencial WebAuthn (zero segredos no localStorage). */
export function readLocalBiometricId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(BIOMETRIC_CREDENTIAL_KEY);
    return raw && raw.length >= 4 ? raw : null;
  } catch {
    return null;
  }
}

export function writeLocalBiometricId(credentialId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!credentialId) window.localStorage.removeItem(BIOMETRIC_CREDENTIAL_KEY);
    else window.localStorage.setItem(BIOMETRIC_CREDENTIAL_KEY, credentialId);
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

export async function createPlatformBiometricCredential(): Promise<BiometricRegistrationData> {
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
  const response = cred.response as AuthenticatorAttestationResponse | undefined;
  const spki = typeof response?.getPublicKey === 'function' ? response.getPublicKey() : null;
  if (!spki) {
    throw new Error(
      'Este navegador não forneceu a chave pública FIDO2 (SPKI). Use sua senha do Diário.',
    );
  }
  return {
    credentialId: toBase64Url(cred.rawId),
    publicKeySpki: toBase64Url(spki),
  };
}

export async function verifyPlatformBiometric(
  credentialId: string,
  serverChallenge: string,
): Promise<BiometricAssertionData> {
  if (typeof window === 'undefined' || !navigator.credentials) {
    throw new Error('Biometria indisponível neste aparelho. Use sua senha do Diário.');
  }
  const challengeBytes = new TextEncoder().encode(serverChallenge);
  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: challengeBytes,
      allowCredentials: [{ id: fromBase64Url(credentialId).buffer as ArrayBuffer, type: 'public-key' }],
      userVerification: 'required',
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!assertion) throw new Error('Verificação biométrica cancelada.');
  const resp = assertion.response as AuthenticatorAssertionResponse | undefined;
  if (!resp?.authenticatorData || !resp.clientDataJSON || !resp.signature) {
    throw new Error('Asserção biométrica incompleta. Use sua senha do Diário.');
  }
  return {
    authenticatorData: toBase64Url(resp.authenticatorData),
    clientDataJSON: toBase64Url(resp.clientDataJSON),
    signature: toBase64Url(resp.signature),
  };
}
