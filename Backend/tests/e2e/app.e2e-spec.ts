import * as https from 'node:https';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { startE2eApp, type E2eApp } from './support/e2e-app';

describe('O app inteiro (E2E)', () => {
  let e2e: E2eApp;
  beforeAll(async () => {
    e2e = await startE2eApp();
  });
  afterAll(() => e2e?.stop());

  it('sobe e responde que está no ar', async () => {
    const { body } = await e2e.http.get('/health').expect(200);
    expect(body).toEqual({ status: 'ok' });
  });

  it('usa um banco deste computador e nenhuma chave de verdade', () => {
    expect(e2e.app.get<Connection>(getConnectionToken()).host).toBe('127.0.0.1');
    expect(process.env.GEMINI_API_KEY).toBe('chave-falsa-dos-testes');
  });

  it('nada sai para a internet, nem por fetch nem por https', async () => {
    await expect(fetch('https://example.com')).rejects.toMatchObject({
      cause: { message: expect.stringContaining('[SAFETY]') },
    });
    const answer = new Promise((resolve, reject) => {
      https.get('https://example.com', resolve).on('error', reject);
    });
    await expect(answer).rejects.toThrow('[SAFETY]');
  });
});
