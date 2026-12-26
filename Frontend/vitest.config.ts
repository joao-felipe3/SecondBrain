import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/unit/**/*.spec.ts'],
    // o Vuetify importa .css dentro dos componentes: precisa passar pelo Vite para os testes montarem VBtn/VIcon
    server: { deps: { inline: ['vuetify'] } },
    // medir a cobertura deixa as telas grandes perto do limite padrão, de 5 s
    testTimeout: process.env.COVERAGE_PART ? 15_000 : 5_000,
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json-summary', 'lcov'],
      // o que nenhum teste carrega também conta, senão uma tela nova sem teste passaria despercebida
      include: ['{components,composables,features,models,pages,plugins,server,stores}/**/*.{ts,vue}'],
      exclude: ['**/*.d.ts'],
      // piso, pouco abaixo do medido em 2026-12-26 (79% das linhas): suba junto com a cobertura. No CI cada parte
      // roda metade dos testes, e o piso só vale depois de juntar as duas
      thresholds: process.env.COVERAGE_PART
        ? undefined
        : { lines: 78, statements: 77, functions: 75, branches: 70 },
    },
  },
  resolve: {
    alias: {
      '~': fileURLToPath(new URL('./', import.meta.url)),
      '@': fileURLToPath(new URL('./', import.meta.url)),
      '#app': fileURLToPath(new URL('./tests/mocks/app.ts', import.meta.url)),
      '#imports': fileURLToPath(new URL('./tests/mocks/app.ts', import.meta.url)),
    },
  },
});
