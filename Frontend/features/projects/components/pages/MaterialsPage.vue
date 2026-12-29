<template>
  <!-- Fontes: os arquivos enviados e o que a web trouxe -->
  <v-sheet class="page-container materials-spread" elevation="0" color="transparent" @click.stop>
    <v-sheet class="page materials-page" elevation="0" color="transparent" @click.stop>
      <h3 class="page-title">📚 Fontes</h3>
      <p class="materials-lead">
        Envie PDFs de aula, provas antigas ou anotações. A IA lê o texto deles ao gerar a WBS e escolhe
        os temas e a ordem pelo que os materiais cobram.
      </p>
      <template v-if="projectId">
        <p v-if="isPhone" class="materials-chest">
          <img :src="CHEST" alt="" />
          <span
            ><strong>Guarde aqui os seus pergaminhos.</strong> PDF de aula, prova antiga ou
            anotação.</span
          >
        </p>
        <ProjectMaterialsPanel :project-id="projectId" />
        <ProjectSourcesExtras :key="projectId" :project-id="projectId" />
      </template>
      <p v-else class="materials-lead">Salve o projeto para enviar materiais.</p>
      <span v-if="isPhone" class="materials-strip" aria-hidden="true" />
    </v-sheet>
  </v-sheet>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import ProjectMaterialsPanel from '~/features/projects/components/ProjectMaterialsPanel.vue';
import ProjectSourcesExtras from '~/features/projects/components/ProjectSourcesExtras.vue';

const props = defineProps<{
  project: { _id?: string; id?: string } | null;
  editing?: boolean;
}>();

const CHEST = '/imagens/phone/tavern-chest.webp';
const { isPhone } = usePhoneLayout();
const projectId = computed(() => String(props.project?._id ?? props.project?.id ?? ''));
</script>

<style scoped>
.materials-chest {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 10px 0;
  padding: 10px 12px;
  border: 2px dashed #9a6a24;
  border-radius: 14px;
  background: #fffaeccc;
  color: #5b3d22;
  font-size: 0.8rem;
  text-align: left;
}

.materials-chest img {
  flex: none;
  width: 56px;
  height: 56px;
  border-radius: 10px;
  box-shadow:
    0 0 0 2px #8a5a18,
    0 3px 6px #0006;
}

.materials-chest strong {
  display: block;
}

.materials-strip {
  display: block;
  height: 76px;
  margin-top: 14px;
  border: 2px solid #8a5a18;
  border-radius: 12px;
  background: url(/imagens/phone/library-strip.webp) center / cover;
  box-shadow:
    inset 0 16px 20px -8px #1a0902aa,
    0 5px 10px #0006;
}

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
