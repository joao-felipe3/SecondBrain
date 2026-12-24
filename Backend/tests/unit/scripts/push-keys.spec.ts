import { contactOf, envValue, withEnvValues } from '../../../scripts/push/env-keys';

describe('chaves do Web Push no .env', () => {
  const keys = { VAPID_PUBLIC_KEY: 'pub$&', VAPID_PRIVATE_KEY: 'priv' };

  it('preenche a linha vazia, acrescenta a que falta e não mexe no resto', () => {
    const before = 'MONGODB_URI=x\r\nVAPID_PUBLIC_KEY=\r\n# fim';
    expect(withEnvValues(before, keys)).toBe(
      'MONGODB_URI=x\r\nVAPID_PUBLIC_KEY=pub$&\r\n# fim\r\nVAPID_PRIVATE_KEY=priv\r\n',
    );
    expect(withEnvValues('', { A: '1' })).toBe('A=1\n');
  });

  it('lê o valor com ou sem aspas e trata o vazio como ausente', () => {
    const text = 'A="um"\nB=\nC = dois\n# D=três';
    expect(['A', 'B', 'C', 'D'].map((name) => envValue(text, name))).toEqual(['um', '', 'dois', '']);
  });

  it('aceita e-mail ou site com https como contato', () => {
    expect(contactOf(' eu@exemplo.com ')).toBe('mailto:eu@exemplo.com');
    expect(contactOf('mailto:eu@exemplo.com')).toBe('mailto:eu@exemplo.com');
    expect(contactOf('https://exemplo.com')).toBe('https://exemplo.com');
    for (const bad of ['', 'eu', 'http://exemplo.com', 'eu@exemplo']) expect(contactOf(bad)).toBeNull();
  });
});
