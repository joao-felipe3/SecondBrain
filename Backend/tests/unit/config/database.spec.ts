import type { Connection } from 'mongoose';
import { HealthController } from '@src/common/http/health.controller';
import { databaseName, usesRealDatabase } from '@src/config/database';

describe('banco de uso e banco de teste', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });
  const as = (NODE_ENV: string, REAL_DATABASE = '') =>
    Object.assign(process.env, { NODE_ENV, REAL_DATABASE });

  it('só o servidor de uso e os testes automáticos abrem o banco do endereço', () => {
    const real = (name: string, asked?: string) => {
      as(name, asked);
      return usesRealDatabase();
    };
    expect(['production', 'test', 'development', ''].map((name) => real(name))).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect(real('development', 'true')).toBe(true);
  });

  it.each([
    ['mongodb+srv://ana:s%2Fenha@banco.exemplo/secondbrain?retryWrites=true', 'secondbrain-teste'],
    ['mongodb://um:27017,dois:27017/dados', 'dados-teste'],
    ['mongodb://127.0.0.1:27017/meu%20banco', 'meu banco-teste'],
    ['mongodb://127.0.0.1:27017/dados-teste', 'dados-teste'],
    ['mongodb://127.0.0.1:27017/?appName=x', 'test-teste'],
    ['mongodb+srv://banco.exemplo', 'test-teste'],
  ])('em desenvolvimento, %s abre %s', (uri, name) => {
    as('development');
    expect(databaseName(uri)).toBe(name);
    as('production');
    expect(databaseName(uri)).toBeUndefined();
  });

  it('a saúde conta quando o ambiente é o de teste, para o site avisar', () => {
    const health = new HealthController({ readyState: 1 } as Connection);
    expect(health.check()).toEqual({ status: 'ok' });
    as('development');
    expect(health.check()).toEqual({ status: 'ok', testDatabase: true });
  });
});
