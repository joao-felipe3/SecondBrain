<template>
  <ShopRoom />
</template>

<script setup lang="ts">
import ShopRoom from '~/features/shop/components/ShopRoom.vue';

// a Taverna da Guilda é uma cena em tela cheia (como o saguão e as outras salas): sem o layout padrão
definePageMeta({ layout: false });
</script>
