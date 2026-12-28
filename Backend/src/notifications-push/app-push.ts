// Avisos do app Android (ADR-043). Quem entrega é o Firebase, que só vê um texto cifrado: a chave nasce no celular.
import { createCipheriv, createSign, randomBytes } from 'node:crypto';

/** A inscrição do app entra no lugar da do navegador, com este começo no endereço. */
const APP_PREFIX = 'fcm:';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

export const isAppEndpoint = (endpoint: string) => endpoint.startsWith(APP_PREFIX);

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

/** `FCM_SERVICE_ACCOUNT`: o arquivo da conta de serviço em base64. */
export function readServiceAccount(value: string | undefined): ServiceAccount | null {
  if (!value) return null;
  try {
    const account = JSON.parse(Buffer.from(value, 'base64').toString('utf8')) as ServiceAccount;
    return account.project_id && account.client_email && account.private_key ? account : null;
  } catch {
    return null;
  }
}

/** AES-256-GCM, com a marca de conferência no fim, como o Android espera. */
export function seal(key: string, text: string): { iv: string; data: string } {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(key, 'base64'), iv);
  const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final(), cipher.getAuthTag()]);
  return { iv: iv.toString('base64'), data: data.toString('base64') };
}

export interface AppMessage {
  endpoint: string;
  key: string;
  body: string;
  ttlSeconds?: number;
  timeoutMs: number;
}

/** O erro leva o mesmo `statusCode` do Web Push, para os dois caminhos terem o mesmo tratamento. */
const failed = (statusCode: number) => Object.assign(new Error('FCM recusou'), { statusCode });

export class AppPush {
  private token: { value: string; until: number } | null = null;

  constructor(private readonly account: ServiceAccount) {}

  async send({ endpoint, key, body, ttlSeconds, timeoutMs }: AppMessage): Promise<void> {
    const project = encodeURIComponent(this.account.project_id);
    const response = await fetch(`https://fcm.googleapis.com/v1/projects/${project}/messages:send`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${await this.accessToken(timeoutMs)}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        message: {
          token: endpoint.slice(APP_PREFIX.length),
          data: seal(key, body),
          // todo aviso aparece na tela: com prioridade normal o celular dormindo o seguraria
          android: {
            priority: 'HIGH',
            ...(ttlSeconds === undefined ? {} : { ttl: `${ttlSeconds}s` }),
          },
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw failed(response.status);
  }

  private async accessToken(timeoutMs: number): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    if (this.token && this.token.until > now) return this.token.value;
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({
      iss: this.account.client_email,
      scope: SCOPE,
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    })}`;
    const signature = createSign('RSA-SHA256')
      .update(unsigned)
      .sign(this.account.private_key, 'base64url');
    const response = await fetch(TOKEN_URL, {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${unsigned}.${signature}`,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    // a chave não vale: o mesmo aviso de "chaves recusadas"
    if (!response.ok) throw failed(response.status >= 500 ? response.status : 401);
    const { access_token, expires_in } = (await response.json()) as {
      access_token: string;
      expires_in: number;
    };
    this.token = { value: access_token, until: now + expires_in - 60 };
    return access_token;
  }
}
