import { envFlag } from './env';

const TEST_SUFFIX = '-teste';

/**
 * Se este servidor abre o banco de uso, o de `MONGODB_URI`. O de desenvolvimento abre outro, ao lado dele: o que se faz
 * para testar não aparece no app de uso (Fase 17, item 39). Os testes automáticos já recebem um banco só deles.
 */
export function usesRealDatabase(): boolean {
  return envFlag('REAL_DATABASE', ['production', 'test'].includes(process.env.NODE_ENV ?? ''));
}

export function isTestDatabase(name: string): boolean {
  return name.endsWith(TEST_SUFFIX);
}

export function testDatabaseName(name: string): string {
  return isTestDatabase(name) ? name : name + TEST_SUFFIX;
}

/** O `dbName` da conexão. Sem ele, vale o banco que está no endereço; se nem lá houver, o MongoDB usa o `test`. */
export function databaseName(uri: string): string | undefined {
  if (usesRealDatabase()) return undefined;
  const [, name = ''] = /^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]*)/.exec(uri) ?? [];
  return testDatabaseName(decodeURIComponent(name) || 'test');
}
