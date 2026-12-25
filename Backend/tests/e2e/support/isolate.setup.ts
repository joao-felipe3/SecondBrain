/**
 * Roda antes de cada arquivo de teste de ponta a ponta. Nada daqui pode chegar ao banco real nem gastar crédito de IA:
 * as variáveis do app saem do ambiente (o `startE2eApp` põe as dele) e só há conexão com o próprio computador.
 */
import * as net from 'node:net';
import { ENV_CATALOG } from '../../../src/config/env';

process.env.NODE_ENV = 'test';
for (const name of Object.keys(ENV_CATALOG)) if (name !== 'NODE_ENV') delete process.env[name];
process.env.GEMINI_API_KEY = 'chave-falsa-dos-testes';

const LOCAL = new Set(['127.0.0.1', '::1', 'localhost']);
const ISOLATED = Symbol.for('secondbrain.e2e.isolated');
type Connect = (this: net.Socket, ...args: unknown[]) => net.Socket;
const proto = net.Socket.prototype as unknown as { connect: Connect; [ISOLATED]?: boolean };

/** `connect` aceita opções, porta e endereço, ou um caminho local; o Node também passa os argumentos já numa lista. */
function hostOf(args: unknown[]): string {
  const [first, second] = (Array.isArray(args[0]) ? args[0] : args) as unknown[];
  if (first && typeof first === 'object') {
    const { path, host } = first as { path?: string; host?: string };
    return path ? 'localhost' : (host ?? 'localhost');
  }
  return typeof second === 'string' ? second : 'localhost';
}

// o módulo `net` é um só para todos os arquivos do mesmo processo do Jest
if (!proto[ISOLATED]) {
  const connect = proto.connect;
  proto.connect = function (...args) {
    const host = hostOf(args);
    if (LOCAL.has(host)) return connect.apply(this, args);
    const refusal = new Error(`[SAFETY] Teste de ponta a ponta tentou sair para ${host}.`);
    process.nextTick(() => this.destroy(refusal));
    return this;
  };
  proto[ISOLATED] = true;
}
