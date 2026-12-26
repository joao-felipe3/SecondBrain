// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const REPO_HINT =
  'use TaskRepository / ProjectRepository; o Model fica só em repositories/ (Fase 7, onda B)';
const TASK_PROJECT_MODEL = [
  {
    selector:
      "Decorator CallExpression[callee.name='InjectModel'][arguments.0.value=/^(Task|Project)$/]",
    message: `InjectModel de Task/Project fora de repositories/: ${REPO_HINT}`,
  },
  {
    selector:
      "Decorator CallExpression[callee.name='InjectModel'][arguments.0.object.name=/^(Task|Project)$/][arguments.0.property.name='name']",
    message: `InjectModel de Task/Project fora de repositories/: ${REPO_HINT}`,
  },
];
const CONTROLLER_MODEL = {
  selector: "Decorator CallExpression[callee.name='InjectModel']",
  message: 'Controller não recebe Model: chame um serviço de caso de uso (Fase 7, onda B)',
};

export default tseslint.config(
  {
    ignores: ['eslint.config.mjs'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-floating-promises': 'warn',
      '@typescript-eslint/no-unsafe-argument': 'warn',
    },
  },
  // Registro sai pelo Logger do Nest: tem nível, hora e o nome de quem escreveu
  { files: ['src/**/*.ts'], rules: { 'no-console': 'error' } },
  // ─── Fase 7 (onda B): Task e Project só pelos repositórios ────────────────
  // Os serviços usam TaskRepository / ProjectRepository (tipos do domínio); só a implementação
  // Mongoose, em `repositories/`, recebe o Model. Controller não recebe Model nenhum.
  // As duas regras ficam juntas no bloco dos controllers porque `no-restricted-syntax` não soma:
  // o último bloco que casa com o arquivo vale sozinho.
  {
    files: ['src/**/*.ts'],
    ignores: ['src/**/repositories/**'],
    rules: { 'no-restricted-syntax': ['error', ...TASK_PROJECT_MODEL] },
  },
  {
    files: ['src/**/*.controller.ts', 'src/**/controllers/**/*.ts'],
    rules: { 'no-restricted-syntax': ['error', ...TASK_PROJECT_MODEL, CONTROLLER_MODEL] },
  },
  // ─── Test files: relax strict unsafe-any rules ───────────────────────────
  // jest.fn() returns `any`, mocks don't match full type signatures, and
  // spy patterns require unbound method refs — noisy noise without real value.
  {
    files: ['tests/**/*.ts', '**/*.spec.ts', '**/*.test.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-function-type': 'off',
      '@typescript-eslint/unbound-method': 'off',
      '@typescript-eslint/require-await': 'off',
    },
  },
);
