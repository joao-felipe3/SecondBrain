import pluginVue from 'eslint-plugin-vue';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

/**
 * ESLint do Frontend (D-01 da Fase 7). Entrou só como aviso: o código antigo tem muita coisa para arrumar, e as
 * regras viram erro aos poucos. O tamanho (`max-lines`, ~400) é o aviso pedido pelo F-04.
 */
export default tseslint.config(
  {
    ignores: [
      '.nuxt/**',
      '.output/**',
      'node_modules/**',
      'public/**',
      'art-source/**',
      'coverage/**',
      'types/api/**',
    ],
  },
  ...tseslint.configs.recommended,
  ...pluginVue.configs['flat/recommended'],
  {
    files: ['**/*.vue'],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
  },
  prettier,
  {
    files: ['**/*.{ts,vue}'],
    rules: {
      'max-lines': ['warn', { max: 400, skipBlankLines: true, skipComments: true }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'vue/multi-word-component-names': 'off',
      'vue/no-v-html': 'warn',
      // quem recebe um dado não o altera: pede ao dono (na folha da tarefa, por `useTaskDraft`)
      'vue/no-mutating-props': 'error',
      // erros de verdade no código antigo: avisos até alguém arrumar
      'vue/no-use-v-if-with-v-for': 'warn',
      '@typescript-eslint/no-unused-expressions': 'warn',
      '@typescript-eslint/ban-ts-comment': 'warn',
      // estilo que o Prettier e o time ainda não padronizaram
      'vue/attributes-order': 'off',
      'vue/attribute-hyphenation': 'off',
      'vue/v-on-event-hyphenation': 'off',
    },
  },
  // nos testes os dados de mentira ainda usam `any`: fica visível, sem barrar
  { files: ['tests/**/*.ts'], rules: { '@typescript-eslint/no-explicit-any': 'warn' } },
);
