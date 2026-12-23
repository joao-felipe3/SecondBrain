<template>
  <EvolutionRoom />
</template>

<script setup lang="ts">
import EvolutionRoom from '~/features/evolution/components/EvolutionRoom.vue';

// a oficina ocupa a tela toda, como as salas: sem o layout padrão
definePageMeta({ layout: false });
</script>
