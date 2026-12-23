import {
  FIRST_WAIT_MS,
  FREE_ATTEMPTS,
  LoginThrottle,
  MAX_WAIT_MS,
} from '../../../../src/shared/auth/login-throttle';

describe('LoginThrottle', () => {
  const start = 1_000_000_000;
  const spend = (throttle: LoginThrottle, now: number) => {
    for (let i = 0; i < FREE_ATTEMPTS; i += 1) expect(throttle.take('casa', now)).toBe(true);
  };

  it('depois dos erros livres, a espera dobra a cada tentativa', () => {
    const throttle = new LoginThrottle();
    spend(throttle, start);
    expect(throttle.take('casa', start + FIRST_WAIT_MS - 1)).toBe(false);
    const second = start + FIRST_WAIT_MS;
    expect(throttle.take('casa', second)).toBe(true);
    expect(throttle.take('casa', second + FIRST_WAIT_MS)).toBe(false);
    expect(throttle.take('casa', second + 2 * FIRST_WAIT_MS)).toBe(true);
  });

  it('a espera tem teto, vale por endereço e some quando a pessoa entra', () => {
    const throttle = new LoginThrottle();
    let now = start;
    spend(throttle, now);
    for (let i = 0; i < 20; i += 1) {
      now += MAX_WAIT_MS;
      expect(throttle.take('casa', now)).toBe(true);
    }
    expect(throttle.take('casa', now + 1)).toBe(false);
    expect(throttle.take('trabalho', now + 1)).toBe(true);
    throttle.clear('casa');
    expect(throttle.take('casa', now + 1)).toBe(true);
  });
});
