import { corsOptions } from '@src/common/config/cors.config';

describe('origens do CORS', () => {
  const before = process.env.CORS_ORIGINS;
  const allows = (origin?: string) => {
    let answer: boolean | undefined;
    corsOptions.origin(origin, (_error, allow) => (answer = allow));
    return answer;
  };

  afterEach(() => {
    if (before === undefined) delete process.env.CORS_ORIGINS;
    else process.env.CORS_ORIGINS = before;
  });

  it('sem a variável, vale a lista do computador', () => {
    delete process.env.CORS_ORIGINS;
    for (const origin of ['http://localhost:8080', 'http://localhost:3001', 'http://127.0.0.1:3001']) {
      expect(allows(origin)).toBe(true);
    }
    expect(allows('https://outro.site')).toBe(false);
    expect(allows(undefined)).toBe(false);
  });

  it('com a variável, só os endereços dela, comparados por inteiro', () => {
    process.env.CORS_ORIGINS = 'https://app.exemplo.com/, https://teste.exemplo.com';
    expect(allows('https://app.exemplo.com')).toBe(true);
    expect(allows('https://teste.exemplo.com')).toBe(true);
    expect(allows('https://app.exemplo.com.golpe.net')).toBe(false);
    expect(allows('http://localhost:8080')).toBe(false);
  });

  it('`*` não libera ninguém', () => {
    process.env.CORS_ORIGINS = '*';
    expect(allows('https://outro.site')).toBe(false);
  });
});
