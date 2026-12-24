// https://nuxt.com/docs/api/configuration/nuxt-config
import { resolve } from 'path';
import vuetify from 'vite-plugin-vuetify';
import { visualizer } from 'rollup-plugin-visualizer';
import { writePrecache } from './build/precache';
import { prunePublicDir } from './build/prunePublic';

export default defineNuxtConfig({
  compatibilityDate: '2024-11-01',
  devtools: { enabled: true },
  alias: {
    // IMPORTANT: do NOT point '@' to filesystem root ("/") on Windows.
    // It can make module resolution crawl the whole drive and hit Vite-node timeouts.
    '@': resolve(__dirname, '.'),
    // Garante que 'form-data' use 'formdata-node' no server. Sem a variável não há alias: apontar 'form-data' para
    // ele mesmo não muda nada e gerava uma entrada inválida (sem "./") no tsconfig, que quebrava o vue-tsc.
    ...(process.env.NUXT_ENV_SSR === 'true' ? { 'form-data': 'formdata-node' } : {}),
  },

  css: [
    'vuetify/styles',
    '~/assets/css/tokens.css',
    '~/assets/css/diegetic-containers.css',
    '~/assets/css/tailwind.css',
    '~/assets/main.css',
    '~/assets/css/phone.css',
    '~/assets/css/phone-windows.css',
    '~/assets/styles/custom-input.css',
  ],

  build: {
    transpile: ['vuetify', 'echarts', 'vue-echarts'],
  },

  postcss: {
    plugins: {
      tailwindcss: {},
      autoprefixer: {},
    },
  },

  vite: {
    define: {
      'process.env.DEBUG': false,
    },
    plugins: [
      vuetify(),
      ...(process.env.ANALYZE === 'true'
        ? [
            visualizer({
              filename: './stats.html',
              open: false,
              gzipSize: true,
              brotliSize: true,
            }),
          ]
        : []),
    ],
    optimizeDeps: {
      exclude: ['form-data', 'nuxt', 'nuxt/app', 'nuxt/dist/app'],
    },
    ssr: {
      external: ['form-data'], // garante que form-data não vá pro client
    },
  },

  modules: ['@vueuse/nuxt'],

  app: {
    pageTransition: { name: 'guild-fade', mode: 'out-in' },
    head: {
      meta: [
        { name: 'theme-color', content: '#1a0f0a' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        // o iPhone não lê estes dois do manifesto
        { name: 'apple-mobile-web-app-title', content: 'SecondBrain' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'black' },
      ],
      link: [
        { rel: 'manifest', href: '/manifest.webmanifest' },
        { rel: 'icon', href: '/favicon.ico', sizes: 'any' },
        { rel: 'apple-touch-icon', href: '/icons/apple-touch-icon.png' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Poppins:wght@100;200;300;400;500;600;700;800;900&display=swap',
        },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Irish+Grover&display=swap',
        },
        {
          // letra de impressão antiga, usada no pergaminho da lista de tomos
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=IM+Fell+English:ital@0;1&family=IM+Fell+English+SC&display=swap',
        },
        {
          // letra de livro para ler no pergaminho (Salão de Crônicas): a IM Fell fica só no título da pedra
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Alegreya:ital,wght@0,400;0,600;0,800;1,400;1,600&family=Alegreya+SC:wght@700;800&display=swap',
        },
      ],
    },
  },

  runtimeConfig: {
    public: {
      apiBase: process.env.NUXT_PUBLIC_API_BASE || 'http://localhost:3000',
    },
  },

  nitro: {
    hooks: {
      // as fontes da arte (PNGs grandes de `public/`) ficam no repositório, mas não vão para o servidor
      compiled(nitro) {
        // o `nuxt generate` passa aqui duas vezes: na primeira, só do pré-render, a saída ainda não existe
        if (nitro.options.dev || nitro.options.preset === 'nitro-prerender') return;
        const { removed, bytes } = prunePublicDir(nitro.options.output.publicDir);
        console.log(
          `[build] public podada: ${removed} arquivos de arte fonte, ${(bytes / 1048576).toFixed(1)} MB`,
        );
        const { version, count } = writePrecache(nitro.options.output.publicDir);
        console.log(`[build] app sem internet: ${count} arquivos, versão ${version}`);
      },
    },
    routeRules: {
      // Proxiar todas as rotas `/api/**` para o backend em localhost:3000
      '/api/**': {
        proxy: process.env.NITRO_API_PROXY || 'http://localhost:3000/**',
      },
    },
  },

  hooks: {
    // o mapa da forja traz a biblioteca de gráficos e quase nunca é aberto: não é baixado adiantado
    'build:manifest'(manifest) {
      for (const [id, chunk] of Object.entries(manifest)) {
        if (id.endsWith('WBSTreeVisualization.vue')) chunk.prefetch = false;
      }
    },
  },

  ssr: true,
});
