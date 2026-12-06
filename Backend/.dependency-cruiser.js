/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'warn',
      comment: 'Warn about circular dependencies in backend codebase',
      from: {},
      to: {
        circular: true,
      },
    },
    {
      name: 'no-orphans',
      severity: 'warn',
      comment: 'Find files that are not referenced by any other file',
      from: {
        orphan: true,
        // `*.types.ts` só tem tipos: o import deles some na compilação e o arquivo pareceria órfão
        pathNot: ['^src/main\\.ts$', '^src/app\\.module\\.ts$', '\\.types\\.ts$'],
      },
      to: {},
    },
    {
      name: 'ai-not-to-domain',
      severity: 'error',
      comment:
        'A camada de IA é infraestrutura: recebe um promptId e devolve dados validados, sem importar o domínio ' +
        '(Fase 7, B-03). O que é regra de projeto mora em projects/; texto puro comum, em shared/.',
      from: { path: '^src/ai/' },
      to: {
        path: '^src/(projects|tasks|traceability|gamification|player|pomodoro|settings|templates)/',
      },
    },
    {
      name: 'no-deprecated-core',
      severity: 'warn',
      comment: 'Warn about usage of deprecated node core modules',
      from: {},
      to: {
        dependencyTypes: ['core'],
        path: ['^punycode$', '^domain$', '^constants$', '^sys$'],
      },
    },
  ],
  options: {
    doNotFollow: {
      path: 'node_modules',
    },
    tsConfig: {
      fileName: 'tsconfig.json',
    },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
    },
  },
};
