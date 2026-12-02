import { createVuetify } from 'vuetify';
import { aliases } from 'vuetify/iconsets/mdi-svg';
import { defineNuxtPlugin } from '#app';
import 'vuetify/styles';
import { mdiIconSet } from '~/composables/ui/mdiIcons';

// Os componentes e diretivas não são registrados aqui: o vite-plugin-vuetify (em nuxt.config.ts) importa só os
// que os templates usam, o que tirou ~195 KB de JS e ~90 KB de CSS do build. Os ícones são SVG, só os usados
// (ver `composables/ui/mdiIcons.ts`), no lugar da fonte @mdi/font.
export default defineNuxtPlugin((nuxtApp) => {
  const vuetify = createVuetify({
    icons: {
      defaultSet: 'mdi',
      aliases,
      sets: {
        mdi: mdiIconSet,
      },
    },
  });

  nuxtApp.vueApp.use(vuetify);
});
