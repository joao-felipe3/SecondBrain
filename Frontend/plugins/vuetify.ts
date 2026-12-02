import { createVuetify } from 'vuetify';
import { defineNuxtPlugin } from '#app';
import 'vuetify/styles';
// Material Design Icons (font-based) - used by mdi-* identifiers in templates
import '@mdi/font/css/materialdesignicons.css';
import { aliases, mdi } from 'vuetify/iconsets/mdi';

// Os componentes e diretivas não são registrados aqui: o vite-plugin-vuetify (em nuxt.config.ts) importa só os
// que os templates usam, o que tirou ~195 KB de JS e ~90 KB de CSS do build.
export default defineNuxtPlugin((nuxtApp) => {
  const vuetify = createVuetify({
    icons: {
      defaultSet: 'mdi',
      aliases,
      sets: {
        mdi,
      },
    },
  });

  nuxtApp.vueApp.use(vuetify);
});
