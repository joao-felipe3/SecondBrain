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
