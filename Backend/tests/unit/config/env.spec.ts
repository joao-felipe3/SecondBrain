import {
  checkEnv,
  envFlag,
  envNumber,
  envString,
  runsBackgroundWork,
  validateEnv,
  ENV_CATALOG,
} from '@src/config/env';

describe('config/env', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  describe('leitura', () => {
    it('envString apara e trata vazio como ausente', () => {
      process.env.X_TEST = '  abc ';
      expect(envString('X_TEST')).toBe('abc');
      process.env.X_TEST = '   ';
      expect(envString('X_TEST')).toBeUndefined();
      delete process.env.X_TEST;
      expect(envString('X_TEST')).toBeUndefined();
    });

    it('envNumber devolve undefined para texto que não é número', () => {
      process.env.X_TEST = '42';
      expect(envNumber('X_TEST')).toBe(42);
      process.env.X_TEST = '0';
      expect(envNumber('X_TEST')).toBe(0);
      process.env.X_TEST = 'dez';
      expect(envNumber('X_TEST')).toBeUndefined();
    });

    it('envFlag aceita 1/true/yes/on e usa o padrão quando vazio', () => {
      for (const on of ['1', 'true', 'YES', 'On']) {
        process.env.X_TEST = on;
        expect(envFlag('X_TEST')).toBe(true);
      }
      process.env.X_TEST = 'false';
      expect(envFlag('X_TEST', true)).toBe(false);
      delete process.env.X_TEST;
      expect(envFlag('X_TEST', true)).toBe(true);
      expect(envFlag('X_TEST')).toBe(false);
    });

    it('lê o ambiente a cada chamada (mudanças em tempo de execução valem)', () => {
      process.env.X_TEST = '1';
      expect(envNumber('X_TEST')).toBe(1);
      process.env.X_TEST = '2';
      expect(envNumber('X_TEST')).toBe(2);
    });
  });

  describe('validação na subida', () => {
    it('sem MONGODB_URI o app não sobe', () => {
      expect(() => validateEnv({})).toThrow(/MONGODB_URI/);
      expect(() => validateEnv({ MONGODB_URI: '  ' })).toThrow(/MONGODB_URI/);
    });

    it('com as obrigatórias, devolve o ambiente como veio', () => {
      const env = { MONGODB_URI: 'mongodb://x', PORT: '3000' };
      expect(validateEnv(env)).toBe(env);
    });

    it('aponta números inválidos e variáveis do projeto que ninguém lê, sem barrar', () => {
      const report = checkEnv({
        MONGODB_URI: 'mongodb://x',
        PORT: 'três mil',
        WBS_LEAF_CONCURRENCY: '2',
        PATH: '/usr/bin',
      });
      expect(report).toEqual({
        missing: [],
        invalidNumbers: ['PORT'],
        unknown: ['WBS_LEAF_CONCURRENCY'],
      });
      expect(() =>
        validateEnv({ MONGODB_URI: 'mongodb://x', PORT: 'três mil', WBS_LEAF_CONCURRENCY: '2' }),
      ).not.toThrow();
    });
  });

  it('só o servidor de uso cuida do que roda sozinho, a não ser que alguém peça', () => {
    const { NODE_ENV } = process.env;
    const runs = (name: string, asked = '') => {
      Object.assign(process.env, { NODE_ENV: name, BACKGROUND_WORK: asked });
      return runsBackgroundWork();
    };
    try {
      expect(['production', 'development', 'test', ''].map((name) => runs(name))).toEqual([
        true,
        false,
        false,
        false,
      ]);
      expect(runs('development', 'true')).toBe(true);
      expect(runs('production', 'off')).toBe(false);
    } finally {
      process.env.NODE_ENV = NODE_ENV;
      delete process.env.BACKGROUND_WORK;
    }
  });

  it('o catálogo cobre toda variável lida em src/', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs') as typeof import('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path') as typeof import('path');
    const root = path.join(__dirname, '../../../src');
    const read: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (full.endsWith('.ts')) read.push(fs.readFileSync(full, 'utf8'));
      }
    };
    walk(root);
    const names = new Set<string>();
    for (const text of read) {
      for (const m of text.matchAll(/env(?:String|Number|Flag)\(\s*'([A-Z0-9_]+)'/g)) names.add(m[1]);
    }
    const missing = [...names].filter((n) => !(n in ENV_CATALOG));
    expect(missing).toEqual([]);
  });
});
