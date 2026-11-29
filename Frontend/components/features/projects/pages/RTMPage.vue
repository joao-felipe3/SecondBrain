<template>
  <v-sheet class="page-container rtm-spread" elevation="0" color="transparent" @click.stop>
    <!-- Rastreabilidade ocupa as duas páginas: a matriz é larga. As ondas ficam na página da WBS. -->
    <v-sheet class="page full-page" elevation="0" color="transparent" @click.stop>
      <h3 class="page-title mb-4">🔗 Jornada Pessoal Rastreável</h3>

      <!-- O projeto pode chegar com `_id` (API) ou `id` (algumas telas): sem isso a matriz não montava -->
      <RTMMatrix v-if="projectId" :projectId="projectId" :smartObjective="project.smartObjective" />
      <p v-else class="rtm-missing">Salve o projeto para montar a jornada rastreável.</p>
    </v-sheet>
  </v-sheet>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import RTMMatrix from '../sections/RTMMatrix.vue';
import type { Project } from '~/models/Project';

const props = defineProps<{
  project: Project;
  editing: boolean;
}>();

const projectId = computed(() => {
  const value = (props.project as any)?._id ?? (props.project as any)?.id ?? '';
  return value ? String(value) : '';
});
</script>

<style scoped>
.page-container {
  display: flex;
  gap: 1rem;
  padding: 0.5rem;
  height: 100%;
  align-items: flex-start;
}

/* A RTM ocupa as duas folhas: sem a linha da lombada atravessando a matriz */
.page-container.rtm-spread::before {
  display: none;
}

/* Presa à altura da página do livro (fora do fluxo): o item do carrossel crescia com a matriz e a
   paginação e os botões ficavam escondidos abaixo do livro, sem rolagem */
.page-container.rtm-spread {
  position: absolute;
  inset: 0;
  height: auto;
  min-height: 0;
}

/* Conteúdo empilhado do topo (o .page global é uma grade "1fr auto", que esticava o título até o meio
   da página e jogava a matriz para o rodapé) */
.page.full-page {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 0.75rem;
  min-height: 0;
  height: 100%;
}

/* nada encolhe: o que não couber rola dentro da página (o v-card tem overflow hidden e, encolhido,
   cortava a paginação e os botões) */
.page.full-page > * {
  flex-shrink: 0;
}

.page.full-page > .page-title {
  flex: none;
  margin-bottom: 0 !important;
}

.rtm-missing {
  margin: 1rem 0 0;
  text-align: center;
  color: #6b4f3a;
}

.page {
  flex: 1;
  min-width: 0;
  padding: 0.5rem;
  background: rgba(255, 255, 255, 0.9);
  border-radius: 8px;
  overflow-y: auto;
  overflow-x: hidden;
  box-sizing: border-box;
}

.left-page {
  border-right: 1px solid #e2e8f0;
}

.right-page {
  border-left: 1px solid #e2e8f0;
}

.page-title {
  font-size: 1rem;
  font-weight: 600;
  margin: 0;
}
</style>
