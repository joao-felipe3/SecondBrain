<template>
  <AcademyHall
    :first-track-id="first.trilha"
    :first-module-id="first.modulo"
    :first-tool="TOOLS[first.abrir]"
  />
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AcademyHall from '~/features/academy/components/AcademyHall.vue';
import type { WorkspaceTab } from '~/features/academy/components/academyTabs';

/** O projeto abre daqui a trilha (`trilha`), o estudo de um módulo (`modulo`) ou uma ferramenta dela (`abrir`). */
const TOOLS: Record<string, WorkspaceTab> = { cartoes: 'flashcards', quizzes: 'quiz' };
const route = useRoute();
const router = useRouter();
const read = (key: string) => String(route.query[key] ?? '');
const first = { trilha: read('trilha'), modulo: read('modulo'), abrir: read('abrir') };

onMounted(() => {
  // recarregar a página depois de sair do estudo não o abre de novo
  if (first.modulo || first.abrir) void router.replace({ query: { trilha: first.trilha } });
});
</script>
