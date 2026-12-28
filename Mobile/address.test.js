const assert = require('node:assert');
const { test } = require('node:test');
const { serverOrigin } = require('./www/address.js');

test('aceita o https do Tailscale, com ou sem o começo, e fica só com a origem', () => {
  assert.strictEqual(serverOrigin(' casa.rede.ts.net '), 'https://casa.rede.ts.net');
  assert.strictEqual(serverOrigin('https://Casa.Rede.ts.net/tasks?x=1'), 'https://casa.rede.ts.net');
});

test('recusa http, outro domínio, usuário no endereço e texto solto', () => {
  for (const bad of [
    '',
    null,
    'http://casa.rede.ts.net',
    'https://exemplo.com',
    'https://casa.ts.net.exemplo.com',
    'https://eu:senha@casa.rede.ts.net',
    'javascript:alert(1)',
    'não é um endereço',
  ]) {
    assert.strictEqual(serverOrigin(bad), null, String(bad));
  }
});
