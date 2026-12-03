<template>
  <v-sheet class="page-container rtm-spread" elevation="0" color="transparent" @click.stop>
    <!-- Ocupa as duas folhas. A pergunta útil para uma pessoa só não é "está coberto?", e sim
         "a jornada está equilibrada no tempo?": por isso o equilíbrio vem primeiro e a tabela de
         vínculos fica recolhida -->
    <v-sheet class="page full-page" elevation="0" color="transparent" @click.stop>
      <h3 class="page-title">⚖️ Equilíbrio da Jornada</h3>

      <template v-if="projectId">
        <v-alert
          v-if="feedback"
          type="success"
          variant="tonal"
          density="compact"
          closable
          class="fix-feedback"
          @click:close="feedback = ''"
        >
          {{ feedback }}
        </v-alert>

        <JourneyBalancePanel
          v-if="balance && requirements.length"
          :balance="balance"
          :requirements="requirements"
          @fix="fixing = $event"
        />

        <JourneyFixDialog
          v-if="balance"
          :project-id="projectId"
          :alert="fixing"
          :requirements="requirements"
          :orphan-packages="balance.orphanPackages"
          @close="fixing = null"
          @done="onFixed"
        />

        <!-- O projeto pode chegar com `_id` (API) ou `id` (algumas telas): sem isso a matriz não montava -->
        <details class="edit-links" :open="!hasJourney">
          <summary class="edit-links-title">
            ✏️ Editar vínculos
            <small>(itens da jornada × pacotes da WBS, gerar ou limpar a jornada)</small>
          </summary>
          <RTMMatrix
            :key="version"
            :projectId="projectId"
            :smartObjective="project.smartObjective"
            @loaded="onLoaded"
          />
        </details>
      </template>
      <p v-else class="rtm-missing">Salve o projeto para montar a jornada rastreável.</p>
    </v-sheet>
  </v-sheet>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import RTMMatrix from '~/features/projects/components/sections/RTMMatrix.vue';
import JourneyBalancePanel from '~/features/projects/components/sections/JourneyBalancePanel.vue';
import JourneyFixDialog from '~/features/projects/components/dialogs/JourneyFixDialog.vue';
import type { BalanceAlert, JourneyBalance } from '~/features/projects/composables/useJourneyBalance';
import type { Project } from '~/models/Project';

const props = defineProps<{
  project: Project;
  editing: boolean;
}>();

interface JourneyRequirement {
  id: string;
  description: string;
  kind?: string;
  hierarchyLevel?: number;
}

const projectId = computed(() => {
  const value = (props.project as any)?._id ?? (props.project as any)?.id ?? '';
  return value ? String(value) : '';
});

const requirements = ref<JourneyRequirement[]>([]);
const balance = ref<JourneyBalance | null>(null);
// Antes de carregar, a tabela fica aberta (sem jornada, é ali que está o botão de gerar)
const loaded = ref(false);
const hasJourney = computed(() => loaded.value && requirements.value.length > 0);

// Correção de um alerta: o diálogo grava e a matriz é remontada para recarregar os dados
const fixing = ref<BalanceAlert | null>(null);
const feedback = ref('');
const version = ref(0);

function onFixed(message: string) {
  fixing.value = null;
  feedback.value = message;
  version.value++;
}

function onLoaded(payload: { requirements: JourneyRequirement[]; balance: unknown }) {
  requirements.value = payload.requirements;
  balance.value = (payload.balance as JourneyBalance | null) ?? null;
  loaded.value = true;
}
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

.edit-links {
  border: 1px solid rgba(110, 70, 30, 0.25);
  border-radius: 8px;
  background: rgba(255, 252, 244, 0.6);
}

.edit-links-title {
  padding: 0.5rem 0.8rem;
  cursor: pointer;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.95rem;
  color: #5a3416;
  text-align: left;
}

.edit-links-title small {
  font-family: var(--font-guild-body, sans-serif);
  font-size: 0.78rem;
  color: #6b4f3a;
}

.edit-links[open] > .edit-links-title {
  border-bottom: 1px solid rgba(110, 70, 30, 0.2);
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

.page-title {
  font-size: 1rem;
  font-weight: 600;
  margin: 0;
}
</style>
