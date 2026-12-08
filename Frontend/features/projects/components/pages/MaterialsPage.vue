<template>
  <!-- Fontes: os arquivos enviados, o que a web trouxe e as perguntas ao material -->
  <v-sheet class="page-container materials-spread" elevation="0" color="transparent" @click.stop>
    <v-sheet class="page materials-page" elevation="0" color="transparent" @click.stop>
      <h3 class="page-title">📚 Fontes</h3>
      <p class="materials-lead">
        Envie PDFs de aula, provas antigas ou anotações. A IA lê o texto deles ao gerar a WBS e escolhe
        os temas e a ordem pelo que os materiais cobram.
      </p>
      <template v-if="projectId">
        <ProjectMaterialsPanel :project-id="projectId" />
        <ProjectSourcesExtras :key="projectId" :project-id="projectId" />
      </template>
      <p v-else class="materials-lead">Salve o projeto para enviar materiais.</p>
    </v-sheet>
  </v-sheet>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import ProjectMaterialsPanel from '~/features/projects/components/ProjectMaterialsPanel.vue';
import ProjectSourcesExtras from '~/features/projects/components/ProjectSourcesExtras.vue';

const props = defineProps<{
  project: { _id?: string; id?: string } | null;
  editing?: boolean;
}>();

const projectId = computed(() => String(props.project?._id ?? props.project?.id ?? ''));
</script>

<style scoped>
.materials-spread {
  position: absolute;
  inset: 0;
  display: flex;
  padding: 0.5rem;
  height: auto;
  min-height: 0;
}

.materials-spread::before {
  display: none;
}

.page.materials-page {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  height: 100%;
  min-height: 0;
  padding: 0.6rem 0.8rem;
  overflow-y: auto;
  overflow-x: hidden;
  background: rgba(255, 255, 255, 0.9);
  border-radius: 8px;
  box-sizing: border-box;
}

.page.materials-page > * {
  flex-shrink: 0;
}

/* o livro justifica o texto das páginas; aqui abriria buracos entre as palavras */
.page.materials-page :is(p, li, span, strong, button) {
  text-align: left !important;
}

.page-title {
  margin: 0 !important;
  font-size: 1.1rem;
}

.materials-lead {
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.45;
  color: #4a3520;
}
</style>
