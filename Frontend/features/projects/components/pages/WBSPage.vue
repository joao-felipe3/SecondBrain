<template>
  <v-sheet class="page-container" :class="{ editing }" elevation="0" color="transparent" @click.stop>
    <!-- LEFT PAGE -->
    <v-sheet
      class="page left-page"
      :class="{ 'has-draft': draft.nodes.value }"
      elevation="0"
      color="transparent"
      @click.stop
    >
      <!-- Rascunho: a WBS recém-gerada, para conferir antes de gravar -->
      <WbsDraftReview
        v-if="draft.nodes.value"
        :nodes="draft.nodes.value"
        :validation="draft.validation.value"
        :budget="draft.budget.value"
        :materials="draft.materials.value"
        :research="draft.research.value"
        :resolving="draft.resolving.value"
        :saving="savingWBS"
        :message="draft.message.value"
        :leaf-count="draft.leafCount.value"
        :total-hours="draft.totalHours.value"
        @update:nodes="draft.applyReview"
        @save="saveDraft"
        @discard="draft.discard"
        @resolve-budget="resolveDraftBudget"
      />

      <div v-else-if="showsEmpty && !project?.smartObjective" class="empty-state">
        <v-icon size="64" color="grey-lighten-1">mdi-file-tree-outline</v-icon>
        <h3 class="mt-2 mb-2 text-medium-emphasis">WBS — Estrutura Analítica</h3>
        <p class="text-body-2 text-medium-emphasis">
          Crie primeiro um objetivo SMART para gerar a WBS automaticamente.
        </p>
      </div>

      <div v-else-if="showsEmpty && project?.smartObjective" class="empty-state">
        <v-icon size="64" color="primary">mdi-file-tree-outline</v-icon>
        <h3 class="mt-2 mb-2">Gerar WBS com IA</h3>
        <p class="text-body-2 text-medium-emphasis mb-4">
          Decomponha seu objetivo SMART em <strong>pacotes de trabalho</strong> (regra 8/80h). Depois, os
          pacotes são distribuídos em <strong>ondas</strong> (Rolling Wave) e cada onda é detalhada em
          <strong>micro-tarefas</strong> quando chega a vez dela.
        </p>
        <PlanResearchPanel
          v-model="useResearch"
          :research="research"
          :researching="researching"
          :error="researchError"
          :disabled="generating"
          @run="runResearch(researchObjective(project?.smartObjective ?? {}))"
        />
        <v-btn
          color="primary"
          prepend-icon="mdi-robot"
          :loading="generating"
          block
          class="wbs-generate-btn"
          @click.stop="generateWBS"
        >
          Gerar WBS Automaticamente
        </v-btn>
        <v-btn
          variant="outlined"
          prepend-icon="mdi-robot"
          block
          class="mt-2"
          data-testid="open-agent"
          @click.stop="showAgent = true"
        >
          Montar o plano inteiro com o agente
        </v-btn>
      </div>

      <div v-else class="wbs-content-wrapper">
        <div
          class="d-flex align-center justify-space-between mb-2"
          style="position: relative; z-index: 10"
        >
          <h3>🌳 WBS</h3>
          <div class="d-flex gap-1">
            <v-btn
              v-if="!editing && project?.smartObjective"
              size="small"
              style="font-size: 0.55rem"
              variant="outlined"
              prepend-icon="mdi-robot"
              data-testid="open-agent"
              @click.stop="showAgent = true"
            >
              Agente
            </v-btn>
            <v-btn
              v-if="!editing"
              size="small"
              style="font-size: 0.55rem"
              variant="outlined"
              prepend-icon="mdi-refresh"
              :loading="generating"
              @click.stop="generateWBS"
            >
              Regerar
            </v-btn>
          </div>
        </div>

        <PlanResearchPanel
          v-if="!editing && project?.smartObjective"
          v-model="useResearch"
          start-collapsed
          :research="research"
          :researching="researching"
          :error="researchError"
          :disabled="generating"
          class="mb-2"
          @run="runResearch(researchObjective(project?.smartObjective ?? {}))"
        />

        <!-- Validation summary -->
        <v-alert
          v-if="validation && !validation.valid"
          type="warning"
          variant="tonal"
          density="compact"
          class="mb-2"
          style="font-size: 0.75rem"
        >
          ⚠️ {{ validation.violations.length }} pacote(s) violam a regra 8/80
        </v-alert>

        <v-alert
          v-else-if="validation && validation.valid && wbsNodes.length > 0"
          type="success"
          variant="tonal"
          density="compact"
          class="mb-2"
          style="font-size: 0.75rem"
        >
          ✅ Todos os pacotes respeitam a regra 8/80
        </v-alert>

        <!-- WBS Stats: no celular, uma placa com frentes, pacotes e horas -->
        <dl v-if="isPhone && wbsNodes.length > 0" class="book-plate">
          <div>
            <dt>frentes</dt>
            <dd>{{ frontCount }}</dd>
          </div>
          <div>
            <dt>pacotes</dt>
            <dd>{{ totalLeafNodes }}</dd>
          </div>
          <div>
            <dt>estimadas</dt>
            <dd>{{ totalHours }}h</dd>
          </div>
        </dl>
        <div v-else-if="wbsNodes.length > 0" class="wbs-stats mb-2">
          <v-chip size="x-small" variant="tonal" color="primary" class="mr-1">
            {{ totalLeafNodes }} pacotes
          </v-chip>
          <v-chip size="x-small" variant="tonal" color="info" class="mr-1">
            {{ totalHours }}h estimadas
          </v-chip>
        </div>

        <!-- WBS Tree -->
        <div class="wbs-tree-container">
          <WBSTreeView
            :nodes="wbsNodes"
            :editing="editing"
            @suggest-decomposition="handleSuggestDecomposition"
            @update-node="handleUpdateNode"
            @delete-node="handleDeleteNode"
            @add-child="handleAddChild"
            @move-node="handleMoveNode"
          />
        </div>

        <!-- Save button in editing mode -->
        <div v-if="editing" class="edit-mode-actions mt-2">
          <p v-if="dirty" class="unsaved-note" data-testid="wbs-unsaved">
            Alterações ainda não salvas. O botão Salvar do livro também grava a WBS.
          </p>
          <v-btn
            color="success"
            variant="flat"
            prepend-icon="mdi-content-save"
            :loading="savingWBS"
            block
            @click.stop="saveChanges"
          >
            Salvar Alterações
          </v-btn>
        </div>
      </div>
    </v-sheet>

    <!-- RIGHT PAGE -->
    <v-sheet class="page right-page" elevation="0" color="transparent" @click.stop>
      <div v-if="hasWBS">
        <h3 class="mb-2">🌊 Planejamento em Ondas</h3>
        <ProjectWavesTimeline
          v-if="project?._id"
          :project-id="project._id"
          :before-plan="saveWBSBeforePlanning"
          :plan-disabled-reason="
            validation?.valid ? '' : 'Corrija as violações 8/80 da WBS antes de planejar as ondas.'
          "
        />

        <!-- Decomposition suggestion -->
        <v-card v-if="decompositionSuggestion" elevation="1" class="mb-3" @click.stop>
          <v-card-text style="padding: 0.75rem">
            <div class="d-flex align-center justify-space-between mb-2">
              <div class="d-flex align-center">
                <v-icon color="warning" size="20" class="mr-2">mdi-auto-fix</v-icon>
                <span class="text-body-2 font-weight-medium">Sugestão de Decomposição</span>
              </div>
              <v-btn icon="mdi-close" variant="text" size="x-small" @click.stop="dismissSuggestion" />
            </div>

            <!-- Sugestão parseada com cards -->
            <div v-if="parsedSuggestion" class="suggestion-list">
              <v-card
                v-for="(item, index) in parsedSuggestion"
                :key="index"
                variant="tonal"
                color="warning"
                class="mb-2"
                elevation="0"
              >
                <v-card-text style="padding: 0.5rem">
                  <div class="d-flex align-center justify-space-between mb-1">
                    <span class="text-caption font-weight-bold">{{ item.name }}</span>
                    <v-chip size="x-small" color="warning">{{ item.estimatedHours }}h</v-chip>
                  </div>
                  <p class="text-caption text-medium-emphasis" style="font-size: 0.65rem">
                    {{ item.description }}
                  </p>
                </v-card-text>
              </v-card>

              <v-btn
                color="warning"
                variant="flat"
                prepend-icon="mdi-check"
                size="small"
                block
                class="mt-2"
                @click.stop="applySuggestion"
              >
                Aplicar Sugestão
              </v-btn>
            </div>

            <!-- Fallback para texto bruto -->
            <div v-else>
              <p class="text-caption text-medium-emphasis" style="white-space: pre-wrap">
                {{ decompositionSuggestion }}
              </p>
            </div>
          </v-card-text>
        </v-card>

        <!-- Conversion success -->
        <v-alert
          v-if="conversionResult"
          type="success"
          variant="tonal"
          density="compact"
          class="mb-2"
          style="font-size: 0.75rem"
          closable
          @click:close="conversionResult = ''"
        >
          {{ conversionResult }}
        </v-alert>
      </div>

      <!-- Empty right page when no WBS -->
      <div v-else class="empty-state">
        <v-icon size="48" color="grey-lighten-1">mdi-information-outline</v-icon>
        <h4 class="mt-2 mb-2 text-medium-emphasis">WBS: pacotes 8/80 vs micro-tarefas</h4>
        <p class="text-caption text-medium-emphasis">
          Na WBS, você cria <strong>pacotes de trabalho</strong> (planejamento) que devem ter entre
          <strong>8 e 80 horas</strong> estimadas.
        </p>
        <p class="text-caption text-medium-emphasis mt-2">
          <strong>&lt; 8h:</strong> muito granular, combine com outros<br />
          <strong>&gt; 80h:</strong> muito amplo, decomponha mais
        </p>
        <p class="text-caption text-medium-emphasis mt-2">
          Depois, os pacotes viram <strong>ondas</strong>; só a onda atual e a próxima são detalhadas em
          <strong>micro-tarefas</strong>.
        </p>
      </div>
    </v-sheet>

    <AgentRunDialog
      v-model="showAgent"
      :project-id="props.project?._id ?? ''"
      :has-plan="hasWBS"
      @approved="onAgentApproved"
    />
  </v-sheet>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import type { PropType } from 'vue';
import PlanResearchPanel from '~/features/projects/components/PlanResearchPanel.vue';
import WbsDraftReview from '~/features/projects/components/WbsDraftReview.vue';
import AgentRunDialog from '~/features/projects/components/dialogs/AgentRunDialog.vue';
import { useWbsDraft, type GeneratedWbs } from '~/features/projects/composables/useWbsDraft';
import { researchObjective, usePlanResearch } from '~/features/projects/composables/usePlanResearch';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import WBSTreeView from '~/features/projects/components/sections/WBSTreeView.vue';
import ProjectWavesTimeline from '~/features/projects/components/sections/ProjectWavesTimeline.vue';
import type { WBSNode } from '~/features/projects/components/sections/wbs-tree.types';
import { countLeaves, sumHours } from '~/features/projects/composables/planningTree';
import {
  addChildNode,
  moveNode,
  parseSuggestion,
  removeNode,
  replaceChildren,
  updateNodeField,
  validateWbsNodes,
  type WbsValidation,
} from '~/features/projects/composables/wbsEditing';
import { apiErrorMessage } from '~/composables/api/http';
import { useWbsApi } from '~/composables/api/useWbsApi';
import { notify } from '~/composables/ui/useNotice';
import type { Project } from '~/models/Project';
import { useBookSaver } from '~/features/projects/composables/useBookSavers';

const props = defineProps({
  project: { type: Object as PropType<Partial<Project> | null>, default: null },
  editing: { type: Boolean, default: false },
});

const emit = defineEmits(['wbs-updated', 'update-field']);

const wbsNodes = ref<WBSNode[]>([]);
const validation = ref<WbsValidation | null>(null);
const generating = ref(false);
// Pesquisa na web do melhor método: opcional, entra na geração (e na regeração) da WBS
const { research, researching, researchError, useResearch, runResearch } = usePlanResearch(
  () => props.project?._id,
);
const savingWBS = ref(false);
// edições da árvore que ainda não foram gravadas no servidor
const dirty = ref(false);
// quem excluiu o último pacote ainda precisa do botão que salva
const showsEmpty = computed(() => !hasWBS.value && !(props.editing && dirty.value));
// a WBS recém-gerada, ainda não gravada
const draft = useWbsDraft(() => props.project?._id);
// o agente que monta o plano inteiro (WBS, ondas, riscos) e só grava quando o usuário aprova
const showAgent = ref(false);
const decompositionSuggestion = ref('');
const parsedSuggestion = ref<WBSNode[] | null>(null);
const suggestionTargetNode = ref<WBSNode | null>(null);
const conversionResult = ref('');

const hasWBS = computed(() => wbsNodes.value.length > 0);
const { isPhone } = usePhoneLayout();
// Com uma raiz só (o projeto), as frentes são os filhos dela
const frontCount = computed(() => {
  const [first, ...others] = wbsNodes.value;
  return !others.length && first?.children?.length ? first.children.length : wbsNodes.value.length;
});

const totalLeafNodes = computed(() => countLeaves(wbsNodes.value));
const totalHours = computed(() => sumHours(wbsNodes.value));

const revalidate = () => {
  validation.value = validateWbsNodes(wbsNodes.value);
};
// Força a árvore a redesenhar depois de uma edição feita no próprio objeto.
const refresh = () => {
  revalidate();
  wbsNodes.value = JSON.parse(JSON.stringify(wbsNodes.value));
};

// Load saved WBS when project changes
watch(
  () => props.project?._id,
  async (newId) => {
    if (newId) {
      await loadWBS();
    }
  },
  { immediate: true },
);

/** O agente gravou o plano aprovado: recarrega a WBS e avisa o livro (ondas e riscos mudaram). */
async function onAgentApproved() {
  draft.discard();
  dirty.value = false;
  await loadWBS();
  notify('Plano aprovado e gravado no projeto.', 'success');
  emit('wbs-updated');
}

async function loadWBS() {
  if (!props.project?._id) return;
  try {
    const saved = await useWbsApi().getWbs<{ nodes?: WBSNode[] } | null>(props.project._id);

    if (saved?.nodes && saved.nodes.length > 0) {
      // Criar uma cópia profunda para evitar mutações inesperadas
      wbsNodes.value = JSON.parse(JSON.stringify(saved.nodes));
      dirty.value = false;
      revalidate();
    }
  } catch (error) {
    // No WBS saved yet, that's fine
    console.debug('No saved WBS found:', error);
  }
}

async function generateWBS() {
  if (!props.project?.smartObjective || !props.project?._id) return;

  generating.value = true;
  try {
    const smart = props.project.smartObjective;
    const weeklyHours = Number(smart.weeklyHours);
    if (!Number.isFinite(weeklyHours) || weeklyHours <= 0) {
      notify('Defina as horas por semana no objetivo SMART antes de gerar a WBS.', 'error');
      return;
    }

    const generated = await useWbsApi().generateWbs<GeneratedWbs>(props.project._id, {
      specific: smart.specific,
      measurable: smart.measurable,
      achievable: smart.achievable,
      relevant: smart.relevant,
      temporal: smart.temporal,
      summary: smart.summary,
      weeklyHours,
      ...(useResearch.value ? { useResearch: true } : {}),
    });

    // nada é gravado: o usuário confere o rascunho e decide
    await draft.open(generated);
  } catch (error) {
    console.error('Erro ao gerar WBS:', error);
    notify(apiErrorMessage(error, 'Erro ao gerar WBS. Tente novamente.'), 'error');
  } finally {
    generating.value = false;
  }
}

/** Grava o rascunho conferido: vira a WBS do projeto. */
async function saveDraft() {
  if (!props.project?._id || !draft.nodes.value?.length) return;
  savingWBS.value = true;
  try {
    await useWbsApi().saveWbs(props.project._id, draft.nodes.value);
    draft.discard();
    dirty.value = false;
    // recarrega para a árvore ter os ids que o servidor deu aos pacotes
    await loadWBS();
    notify('WBS salva.', 'success');
    emit('wbs-updated');
  } catch (error) {
    console.error('Erro ao salvar WBS:', error);
    notify(apiErrorMessage(error, 'Erro ao salvar a WBS. Tente novamente.'), 'error');
  } finally {
    savingWBS.value = false;
  }
}

async function resolveDraftBudget(strategy: 'normalize' | 'reject') {
  const kept = await draft.resolveBudget(strategy);
  if (!kept) notify('WBS rejeitada por excesso de budget. Ajuste o SMART e gere de novo.', 'info');
}

/** Devolve false quando a gravação falha (o aviso já é mostrado aqui). Vazia, só se a pessoa excluiu os pacotes. */
async function saveWBS(): Promise<boolean> {
  if (!props.project?._id || (!wbsNodes.value.length && !dirty.value)) return false;

  savingWBS.value = true;
  try {
    await useWbsApi().saveWbs(props.project._id, wbsNodes.value);
    dirty.value = false;
    return true;
  } catch (error) {
    console.error('Erro ao salvar WBS:', error);
    notify('Erro ao salvar a WBS. Tente novamente.', 'error');
    return false;
  } finally {
    savingWBS.value = false;
  }
}

// Antes de planejar as ondas, salva a WBS (o planejamento lê os pacotes do banco).
async function saveWBSBeforePlanning(): Promise<boolean> {
  if (!props.project?._id || wbsNodes.value.length === 0) return false;
  try {
    await useWbsApi().saveWbs(props.project._id, wbsNodes.value);
    await loadWBS();
    return true;
  } catch (error) {
    notify(`Erro ao salvar a WBS: ${apiErrorMessage(error)}`, 'error');
    return false;
  }
}

function clearSuggestion() {
  decompositionSuggestion.value = '';
  parsedSuggestion.value = null;
  suggestionTargetNode.value = null;
}

async function handleSuggestDecomposition(node: WBSNode) {
  if (!props.project?._id) return;

  decompositionSuggestion.value = 'Gerando sugestão...';
  parsedSuggestion.value = null;
  suggestionTargetNode.value = null;

  try {
    const suggested = await useWbsApi().suggestDecomposition<{ suggestion: string }>(props.project._id, {
      name: node.name,
      description: node.description,
      estimatedHours: node.estimatedHours,
    });

    decompositionSuggestion.value = suggested.suggestion;
    suggestionTargetNode.value = node;
    parsedSuggestion.value = parseSuggestion(suggested.suggestion);
  } catch (error) {
    console.error('Erro ao gerar sugestão:', error);
    decompositionSuggestion.value = 'Erro ao gerar sugestão de decomposição.';
  }
}

async function applySuggestion() {
  if (!parsedSuggestion.value || !suggestionTargetNode.value) return;

  wbsNodes.value = replaceChildren(wbsNodes.value, suggestionTargetNode.value, parsedSuggestion.value);
  revalidate();
  clearSuggestion();

  // Auto-save after applying suggestion
  if (await saveWBS()) notify('Sugestão aplicada e salva.', 'success');
}

const dismissSuggestion = clearSuggestion;

// Node editing handlers
function handleUpdateNode(payload: { nodeId?: string; field: string; value: unknown }) {
  if (updateNodeField(wbsNodes.value, payload.nodeId, payload.field, payload.value)) {
    dirty.value = true;
    refresh();
  }
}

function handleDeleteNode(nodeId?: string) {
  wbsNodes.value = removeNode(wbsNodes.value, nodeId);
  dirty.value = true;
  revalidate();
}

function handleAddChild(parentNodeId?: string) {
  if (addChildNode(wbsNodes.value, parentNodeId)) {
    dirty.value = true;
    refresh();
  }
}

function handleMoveNode(payload: { sourceId?: string; targetId?: string }) {
  const moved = moveNode(wbsNodes.value, payload.sourceId, payload.targetId);
  if (!moved) return;
  wbsNodes.value = moved;
  dirty.value = true;
  revalidate();
}

/** Botão "Salvar Alterações": grava e confirma na tela. */
async function saveChanges() {
  if (await saveWBS()) notify('WBS salva.', 'success');
}

// o "Salvar" do livro grava a WBS pendente junto com os dados do projeto
useBookSaver(async () => !dirty.value || saveWBS());
</script>

<style scoped>
.page-container {
  display: flex;
  gap: 1rem;
  padding: 0.5rem;
  height: 100%;
}

.page {
  flex: 1;
  min-width: 0;
  padding: 1rem;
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

/* Com o rascunho aberto a página não rola: só a lista de pacotes rola e os botões ficam à vista */
.left-page.has-draft {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.page-container.editing .page {
  background: rgba(255, 255, 255, 0.95);
}

.empty-state {
  text-align: center;
  padding: 1rem;
  margin-top: 1rem;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.wbs-content-wrapper {
  max-width: 100%;
  box-sizing: border-box;
}

.page-container.editing .wbs-content-wrapper {
  width: 80%;
}

.wbs-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}

.wbs-tree-container {
  max-height: 60vh;
  overflow: auto;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  padding: 0.5rem;
  background: #fafbfc;
  position: relative;
  z-index: 1;
  width: 100%;
  box-sizing: border-box;
  contain: layout;
}

.gap-1 {
  gap: 0.25rem;
}

.wbs-generate-btn {
  font-size: 0.75rem;
  height: 44px !important;
  min-height: 44px !important;
  max-height: 44px !important;
}

.right-page .v-card {
  max-width: 100%;
  box-sizing: border-box;
  min-width: 0;
}

.right-page .v-card-text {
  max-width: 100%;
  box-sizing: border-box;
  min-width: 0;
}

.right-page .v-btn {
  max-width: 100%;
  word-wrap: break-word;
  white-space: normal;
  height: auto !important;
  min-height: 36px;
}

.preview-list {
  max-height: 160px;
  overflow-y: auto;
  padding-right: 4px;
}

.unsaved-note {
  margin: 0 0 0.4rem;
  font-size: 0.8rem;
  color: #9a5a00;
}

.edit-mode-actions {
  padding: 0.5rem 0;
}

.edit-mode-actions .v-btn {
  font-size: 0.75rem;
}
</style>
