import { assertAuthInCloud } from '@src/shared/auth/auth-required';

describe('assertAuthInCloud', () => {
  const env = { ...process.env };
  beforeEach(() => {
    process.env = { NODE_ENV: 'development' };
  });
  afterAll(() => {
    process.env = env;
  });

  it('no computador sobe sem a sessão exigida', () => {
    expect(() => assertAuthInCloud()).not.toThrow();
  });

  it.each([
    ['NODE_ENV', 'production'],
    ['RENDER', 'true'],
    ['FLY_APP_NAME', 'app'],
  ])('com %s=%s só sobe com AUTH_REQUIRED', (name, value) => {
    process.env[name] = value;
    expect(() => assertAuthInCloud()).toThrow(/AUTH_REQUIRED/);
    process.env.AUTH_REQUIRED = 'false';
    expect(() => assertAuthInCloud()).toThrow(/AUTH_REQUIRED/);
    process.env.AUTH_REQUIRED = 'true';
    expect(() => assertAuthInCloud()).not.toThrow();
  });
});
