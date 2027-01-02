<template>
  <AcademyHall
    :first-track-id="first.trilha"
    :first-module-id="first.modulo"
    :first-tool="TOOLS[first.abrir]"
    :target="target"
  />
</template>

<script setup lang="ts">
import { onMounted, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AcademyHall from '~/features/academy/components/AcademyHall.vue';
import type { WorkspaceTab } from '~/features/academy/components/academyTabs';

/**
 * O projeto abre daqui a trilha (`trilha`), o estudo de um módulo (`modulo`) ou uma ferramenta dela (`abrir`).
 * As notas abrem a trilha com o roteiro no módulo delas (`roteiro`).
 */
const TOOLS: Record<string, WorkspaceTab> = { cartoes: 'flashcards', quizzes: 'quiz' };
const route = useRoute();
const router = useRouter();
const read = (key: string) => String(route.query[key] ?? '');
const first = { trilha: read('trilha'), modulo: read('modulo'), abrir: read('abrir') };

const asked = () =>
  route.query.trilha ? { trackId: read('trilha'), moduleId: read('roteiro') } : undefined;
const target = shallowRef(asked());
// um objeto novo mesmo que o endereço seja o de antes: o pedido vale de novo
watch(
  () => route.query,
  () => (target.value = asked()),
);

onMounted(() => {
  // recarregar a página depois de sair do estudo não o abre de novo
  if (first.modulo || first.abrir) void router.replace({ query: { trilha: first.trilha } });
});
</script>
