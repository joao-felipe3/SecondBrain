<!-- Uma imagem do personagem querido, com o acessório por cima quando está posto -->
<template>
  <span class="partner-image" aria-hidden="true">
    <img v-for="src in partnerLayers(partner, part)" :key="src" :src="src" alt="" />
  </span>
</template>

<script setup lang="ts">
import {
  partnerLayers,
  type PartnerCharacter,
  type PartnerPicture,
} from '~/features/adventure/composables/usePartnerCharacter';

defineProps<{
  partner: Pick<PartnerCharacter, 'art' | 'wearing'>;
  part: PartnerPicture;
}>();
</script>

<style scoped>
.partner-image {
  display: block;
  position: relative;
  overflow: hidden;
}
img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  image-rendering: inherit;
}
img + img {
  position: absolute;
  inset: 0;
}
</style>
