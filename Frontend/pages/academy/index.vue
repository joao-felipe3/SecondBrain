<template>
  <!-- `?trilha=` e `?modulo=`: a página do projeto e as notas abrem a trilha e o módulo delas -->
  <AcademyHall :target="target" />
</template>

<script setup lang="ts">
import { shallowRef, watch } from 'vue';
import { useRoute } from 'vue-router';
import AcademyHall from '~/features/academy/components/AcademyHall.vue';

const route = useRoute();
const asked = () =>
  route.query.trilha
    ? { trackId: String(route.query.trilha), moduleId: String(route.query.modulo ?? '') }
    : undefined;
const target = shallowRef(asked());
// um objeto novo mesmo que o endereço seja o de antes: o pedido vale de novo
watch(
  () => route.query,
  () => (target.value = asked()),
);
</script>
