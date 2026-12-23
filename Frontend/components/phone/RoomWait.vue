<!-- O instante entre o HTML do servidor e a tela montada, quando ainda não se sabe se é celular ou computador. Só
     adianta a arte certa para cada um; quem está na frente nessa hora é a tela de carregamento. -->
<template>
  <picture class="room-wait" aria-hidden="true">
    <source :media="PHONE_QUERY" :srcset="`/imagens/phone/${phone}.webp`" />
    <img :src="`/imagens/${desktop}.webp`" alt="" fetchpriority="high" />
  </picture>
</template>

<script setup lang="ts">
import { PHONE_QUERY } from '~/composables/ui/usePhoneLayout';

/** nomes dos arquivos, sem a extensão: a arte inteira da sala e o recorte do celular */
defineProps<{ desktop: string; phone: string }>();
</script>

<style scoped>
.room-wait {
  position: fixed;
  inset: 0;
  opacity: 0;
  pointer-events: none;
}

.room-wait img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
