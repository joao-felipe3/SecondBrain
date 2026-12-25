<template>
  <v-dialog v-model="isOpen" max-width="900" persistent scrollable style="height: 95vh">
    <v-card class="forge-card">
      <!-- Cabeçalho de madeira da forja -->
      <div class="forge-header">
        <span class="forge-emblem" aria-hidden="true">⚒️</span>
        <div class="forge-titles">
          <h2 class="forge-title">Forja de Missões · Onda {{ wave?.waveNumber ?? '' }}</h2>
          <p class="forge-subtitle">
            {{
              forgeModel === null
                ? 'Cada pacote da onda é forjado em missões de 1 a 4 pomodoros'
                : `Modelo da IA: ${forgeModelLabel(forgeModel)}`
            }}
          </p>
        </div>
        <v-btn
          icon="mdi-close"
          size="small"
          variant="text"
          class="forge-close"
          aria-label="Fechar a forja"
          @click="handleCancel"
        />
      </div>

      <ConversionProgressHeader
        :current-index="currentIndex"
        :total-leafs="totalLeafs"
        :accumulated-hours="accumulatedHours"
        :total-budget-hours="totalBudgetHours"
        :progress-percentage="progressPercentage"
        :status-color="statusColor"
        :status-text="statusText"
      />

      <div class="main-content-wrapper">
        <v-expand-transition>
          <div v-if="currentLeaf" class="px-4">
            <WBSTreeVisualization
              :leaf-nodes="leafNodes"
              :current-index="currentIndex"
              @leaf-clicked="openLeafDetailDialog"
              @task-clicked="openMicroTaskDialog"
            />
          </div>
        </v-expand-transition>

        <div class="content-grid px-4 pb-4 pt-4">
          <LeafNodesList :leaf-nodes="leafNodes" :current-index="currentIndex" />
          <LeafDetailsPanel
            :forging="processing"
            :failed="generationFailed"
            :current-leaf="currentLeaf"
            :current-generated-result="currentGeneratedResult"
            :difference-percentage="differencePercentage"
            :difference-class="differenceClass"
            :budget-alert-type="budgetAlertType"
            @task-clicked="openMicroTaskDialog"
          />
        </div>
      </div>

      <div
        v-if="currentGeneratedResult && (autoAuditing || autoAudit)"
        class="px-4 pt-2 pb-2 forge-audit"
      >
        <v-alert
          v-if="autoAuditing"
          type="info"
          variant="tonal"
          density="compact"
          icon="mdi-magnify"
          class="forge-note"
        >
          O mestre da guilda está revisando este pacote (repetição e discrepância)...
        </v-alert>
        <v-alert
          v-else-if="autoAudit"
          :type="autoAudit.suggestedAction === 'none' ? 'success' : 'warning'"
          variant="tonal"
          density="compact"
          closable
          class="forge-note"
          @click:close="autoAudit = null"
        >
          <div class="text-caption">
            <strong>Revisão do mestre — {{ autoAudit.diagnosis }}:</strong>
            {{ autoAudit.rationale }}
          </div>
          <template v-if="autoAudit.suggestedAction !== 'none'" #append>
            <v-btn
              size="small"
              variant="flat"
              class="guild-btn guild-btn--gold"
              :disabled="processing"
              @click="applyAutoAudit"
            >
              Aplicar sugestão
            </v-btn>
          </template>
        </v-alert>
      </div>

      <ConversionActions
        :current-generated-result="currentGeneratedResult"
        :is-last-leaf="isLastLeaf"
        :processing="processing"
        :difference-percentage="differencePercentage"
        :approved-tasks-count="tasksToSaveCount"
        :can-forge="Boolean(currentLeaf)"
        :failed="generationFailed"
        @cancel="handleCancel"
        @regenerate="handleRegenerate"
        @retry="generateCurrentLeaf()"
        @open-model-selection="modelSelectionDialogOpen = true"
        @open-resolution="resolutionDialogOpen = true"
        @approve-and-continue="handleApproveAndContinue"
        @save-all="handleSaveAll"
      />

      <ModelSelectionDialog
        v-model="modelSelectionDialogOpen"
        :current="forgeModel ?? ''"
        :replaces="Boolean(currentGeneratedResult)"
        @choose="forgeWithModel"
      />

      <ResolutionDialog
        v-model="resolutionDialogOpen"
        :project-id="projectId"
        :current-leaf="currentLeaf"
        :current-generated-result="currentGeneratedResult"
        :difference-percentage="differencePercentage"
        @resolved="handleResolution"
      />

      <MicroTaskPaperDialog v-model="microTaskDialogOpen" :task="selectedMicroTask" />
      <LeafNodePaperDialog v-model="leafDetailDialogOpen" :leaf-node="selectedLeafNode" />
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref, computed, defineAsyncComponent, watch } from 'vue';
import type { PropType } from 'vue';
import { apiErrorMessage } from '~/composables/api/http';
import { useWbsApi } from '~/composables/api/useWbsApi';
import { notify } from '~/composables/ui/useNotice';
import { askConfirm } from '~/composables/ui/useConfirm';
import { buildAuditResolution } from '~/features/projects/composables/useConversionHelpers';
import { forgeModelLabel } from '~/features/projects/composables/forgeModels';
import { buildSliceHoursPayload } from '~/features/projects/composables/useWaveHorizon';
import type {
  GeneratedTask,
  GeneratedTasks,
  LeafAudit,
  LeafNode,
  ResolutionPayload,
} from '~/features/projects/composables/useConversionHelpers';
import {
  budgetAlertTypeFor,
  buildSaveConfirmation,
  dedupeRepeatedTasks,
  differenceClassFor,
  differencePct,
  pruneByPriority,
  roundToHalfHour,
  summarizeTasks,
  withTasks,
} from '~/features/projects/composables/conversionTasks';
import ConversionProgressHeader from '~/features/projects/components/dialogs/conversion/ConversionProgressHeader.vue';
import LeafNodesList from '~/features/projects/components/dialogs/conversion/LeafNodesList.vue';
import LeafDetailsPanel from '~/features/projects/components/dialogs/conversion/LeafDetailsPanel.vue';
import ConversionActions from '~/features/projects/components/dialogs/conversion/ConversionActions.vue';
import ModelSelectionDialog from '~/features/projects/components/dialogs/conversion/ModelSelectionDialog.vue';
import ResolutionDialog from '~/features/projects/components/dialogs/conversion/ResolutionDialog.vue';
import MicroTaskPaperDialog from '~/features/projects/components/dialogs/conversion/MicroTaskPaperDialog.vue';
import LeafNodePaperDialog from '~/features/projects/components/dialogs/conversion/LeafNodePaperDialog.vue';
import type { Project } from '~/models/Project';
import type { TaskLike } from '~/models/Task';

// o mapa traz a biblioteca de gráficos: só é baixado quando a conversão começa
const WBSTreeVisualization = defineAsyncComponent(
  () => import('~/features/projects/components/visualization/WBSTreeVisualization.vue'),
);

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  project: { type: Object as PropType<Pick<Project, '_id'> | null>, default: null },
  // Onda a detalhar: cada item do diálogo é uma fatia (pacote WBS × onda) ainda não detalhada.
  wave: { type: Object as PropType<{ _id: string; waveNumber: number } | null>, default: null },
  preferences: { type: Object, default: () => ({}) },
});

const emit = defineEmits(['update:modelValue', 'complete', 'cancel']);

const isOpen = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val),
});

// State
const leafNodes = ref<LeafNode[]>([]);
const currentIndex = ref(0);
const currentGeneratedResult = ref<GeneratedTasks | null>(null);
const processing = ref(false);
const generationFailed = ref(false);
/** Modelo escolhido para esta forja ('' é o padrão do servidor); `null` até escolher. */
const forgeModel = ref<string | null>(null);
const generationPreferences = computed<Record<string, unknown>>(() =>
  forgeModel.value ? { ...props.preferences, modelOverride: forgeModel.value } : props.preferences,
);
// Auditoria automática do pacote atual (roda ao fim de cada geração)
const autoAudit = ref<LeafAudit | null>(null);
const autoAuditing = ref(false);
const approvedTasks = ref<GeneratedTask[]>([]);
const accumulatedHours = ref(0);

const modelSelectionDialogOpen = ref(false);
const resolutionDialogOpen = ref(false);
const microTaskDialogOpen = ref(false);
const selectedMicroTask = ref<TaskLike | null>(null);
const leafDetailDialogOpen = ref(false);
const selectedLeafNode = ref<LeafNode | null>(null);

const wbsUpdates = ref<
  Array<{
    nodeId?: string;
    sliceId?: string;
    path: string;
    oldEstimatedHours: number;
    newEstimatedHours: number;
    reason: string;
  }>
>([]);

// Computed
const projectId = computed(() => String(props.project?._id ?? ''));
// Aprovadas + as que estão em revisão agora (salvas juntas em "Salvar Todas").
const tasksToSaveCount = computed(
  () => approvedTasks.value.length + (currentGeneratedResult.value?.tasks?.length || 0),
);
const totalLeafs = computed(() => leafNodes.value.length);
const currentLeaf = computed(() => leafNodes.value[currentIndex.value]);
const isLastLeaf = computed(() => currentIndex.value === totalLeafs.value - 1);
const progressPercentage = computed(() =>
  totalLeafs.value > 0 ? (currentIndex.value / totalLeafs.value) * 100 : 0,
);
const totalBudgetHours = computed(() =>
  leafNodes.value.reduce((sum, leaf) => sum + (leaf.node.estimatedHours || 0), 0),
);
const statusColor = computed(() => {
  if (processing.value) return 'primary';
  if (currentIndex.value === totalLeafs.value) return 'success';
  return 'info';
});
const statusText = computed(() => {
  if (processing.value) return 'Forjando...';
  if (currentIndex.value === totalLeafs.value) return 'Forja concluída';
  if (currentIndex.value === 0) return 'Pronta para forjar';
  return 'Em andamento';
});
const differencePercentage = computed(() => {
  if (!currentGeneratedResult.value || !currentLeaf.value) return 0;
  return differencePct(
    currentLeaf.value.node.estimatedHours,
    currentGeneratedResult.value.generatedHours,
  );
});
const differenceClass = computed(() => differenceClassFor(differencePercentage.value));
const budgetAlertType = computed(() => budgetAlertTypeFor(differencePercentage.value));

// Mutation helpers
function applyRebaseline(newHours: number, reason: string) {
  if (!currentLeaf.value) return;
  const oldHours = Number(currentLeaf.value.node.estimatedHours || 0);
  const rounded = roundToHalfHour(newHours);
  currentLeaf.value.node.estimatedHours = rounded;
  wbsUpdates.value.push({
    nodeId: currentLeaf.value.node._id,
    sliceId: currentLeaf.value.sliceId,
    path: currentLeaf.value.path,
    oldEstimatedHours: oldHours,
    newEstimatedHours: rounded,
    reason,
  });
}
// Guarda as missões geradas na fatia atual.
function storeGenerated(tasks: TaskLike[], hours: number) {
  const leaf = currentLeaf.value;
  if (!leaf) return;
  leaf.generatedTasks = tasks;
  leaf.generatedHours = hours;
}
// Grava a lista nova de missões no resultado em revisão e na fatia atual.
function setCurrentTasks(tasks: TaskLike[], dedupeRemoved?: number) {
  const result = withTasks(currentGeneratedResult.value ?? {}, tasks, dedupeRemoved);
  currentGeneratedResult.value = result;
  storeGenerated(tasks, result.generatedHours);
}
function applyDedupeOnly() {
  if (!currentGeneratedResult.value) return;
  const deduped = dedupeRepeatedTasks(currentGeneratedResult.value.tasks || []);
  setCurrentTasks(deduped.tasks, deduped.removed);
}
function applySimplifyToTargetPomodoros(targetPomodoros: number) {
  if (!currentGeneratedResult.value) return;
  const deduped = dedupeRepeatedTasks(currentGeneratedResult.value.tasks || []);
  const adjusted = pruneByPriority(deduped.tasks, targetPomodoros);
  setCurrentTasks(adjusted.tasks, (currentGeneratedResult.value.dedupeRemoved || 0) + deduped.removed);
}
function applySimplifyToBudget() {
  if (!currentGeneratedResult.value || !currentLeaf.value) return;
  applySimplifyToTargetPomodoros(Math.round(Number(currentLeaf.value.node.estimatedHours || 0) * 2));
}
function applySimplifyToTargetHours(targetHours: number, estimateUpdateReason?: string) {
  if (!currentGeneratedResult.value || !currentLeaf.value) return;
  const hours = Math.max(0, Number(targetHours || 0));
  applySimplifyToTargetPomodoros(Math.round(hours * 2));
  if (estimateUpdateReason) applyRebaseline(hours, estimateUpdateReason);
}

// Resolution dispatcher
function handleResolution(payload: ResolutionPayload) {
  switch (payload.type) {
    case 'rebaseline':
      applyRebaseline(payload.hours, payload.reason);
      break;
    case 'dedupe':
      applyDedupeOnly();
      break;
    case 'simplify-to-budget':
      applySimplifyToBudget();
      break;
    case 'simplify-to-target':
      applySimplifyToTargetHours(payload.targetHours, payload.reason);
      break;
    case 'dedupe-then-rebaseline':
      applyDedupeOnly();
      applyRebaseline(payload.hours, payload.reason);
      break;
    case 'dedupe-then-simplify-to-target':
      applyDedupeOnly();
      applySimplifyToTargetHours(payload.targetHours, payload.reason);
      break;
    case 'dedupe-then-simplify-to-budget':
      applyDedupeOnly();
      applySimplifyToBudget();
      break;
    case 'regenerate':
      void generateCurrentLeaf(true);
      break;
    case 'dedupe-then-complete':
      void completeCurrentLeaf();
      break;
  }
}

// API
async function initializeLeafNodes() {
  processing.value = true;
  try {
    if (!props.wave?._id) return;
    const detail = await useWbsApi().waveDetailItems<{ items: LeafNode[] }>(
      projectId.value,
      props.wave._id,
    );
    leafNodes.value = detail.items;
    wbsUpdates.value = [];
    currentIndex.value = 0;
    approvedTasks.value = [];
    accumulatedHours.value = 0;
    currentGeneratedResult.value = null;
    generationFailed.value = false;
    forgeModel.value = null;
    if (leafNodes.value.length === 0) {
      notify('Esta onda não tem fatias pendentes de detalhamento.');
      isOpen.value = false;
      return;
    }
    // nada é gerado antes de a pessoa escolher o modelo
    modelSelectionDialogOpen.value = true;
  } catch (error) {
    console.error('Erro ao inicializar leafs:', error);
    notify(`Erro ao preparar o detalhamento da onda: ${apiErrorMessage(error)}`, 'error');
  } finally {
    processing.value = false;
  }
}
// Auditoria automática: ao fim de cada geração. Dentro do limiar o backend só checa repetição
// (sem IA); fora dele, consulta a IA. Roda em segundo plano e nunca bloqueia a revisão.
async function runAutoAudit() {
  const leafIndex = currentIndex.value;
  const leaf = currentLeaf.value;
  const result = currentGeneratedResult.value;
  if (!leaf || !result) return;
  autoAudit.value = null;
  autoAuditing.value = true;
  try {
    const audit = await useWbsApi().auditLeafDiscrepancy<LeafAudit>(projectId.value, {
      leafNode: leaf.node,
      nodePath: leaf.path,
      generatedHours: result.generatedHours,
      tasks: (result.tasks || []).map((t) => ({
        name: t.name,
        pomodorosPlanned: t.pomodorosPlanned,
        priority: t.priority,
        microTaskType: t.microTaskType,
        themeTag: t.themeTag,
        contextTag: t.contextTag,
        cognitiveMode: t.cognitiveMode,
      })),
    });
    // O usuário pode ter avançado de pacote enquanto a auditoria rodava.
    if (currentIndex.value === leafIndex) autoAudit.value = audit;
  } catch (error) {
    console.warn('Auditoria automática falhou:', apiErrorMessage(error));
  } finally {
    autoAuditing.value = false;
  }
}
function applyAutoAudit() {
  if (!autoAudit.value || !currentGeneratedResult.value) return;
  const resolution = buildAuditResolution(autoAudit.value, currentGeneratedResult.value.generatedHours);
  autoAudit.value = null;
  if (resolution) handleResolution(resolution);
}

// Gera (pré-visualiza) as micro-tarefas da fatia atual e pré-carrega as duas próximas.
async function requestSliceTasks(fresh: boolean) {
  // o `regenerateNonce` é só deste pedido: adiantar as próximas com ele geraria tarefas que ninguém usa
  const prefetchSliceIds = fresh
    ? []
    : leafNodes.value
        .slice(currentIndex.value + 1, currentIndex.value + 3)
        .map((l) => l.sliceId)
        .filter(Boolean);
  const preferences = fresh
    ? { ...generationPreferences.value, regenerateNonce: String(Date.now()) }
    : generationPreferences.value;
  return useWbsApi().generateSliceTasks<GeneratedTasks>(
    projectId.value,
    String(props.wave?._id),
    String(currentLeaf.value?.sliceId),
    { preferences, prefetchSliceIds },
  );
}

// `fresh` ignora o cache do servidor: sem isso, "Regenerar" devolve exatamente as mesmas tarefas.
async function generateCurrentLeaf(fresh = false) {
  if (!currentLeaf.value) return;
  processing.value = true;
  currentGeneratedResult.value = null;
  autoAudit.value = null;
  generationFailed.value = false;
  try {
    const generated = await requestSliceTasks(fresh);
    currentGeneratedResult.value = generated;
    storeGenerated(generated.tasks, generated.generatedHours);
    void runAutoAudit();
  } catch (error) {
    generationFailed.value = true;
    console.error('Erro ao gerar as missões:', error);
    notify(`Erro ao gerar as missões: ${apiErrorMessage(error)}`, 'error');
  } finally {
    processing.value = false;
  }
}
// Auditoria "incompleto": remove tarefas repetidas e gera só as que faltam para as horas do pacote.
async function completeCurrentLeaf() {
  if (!currentLeaf.value || !currentGeneratedResult.value) return;
  applyDedupeOnly();
  const current = currentGeneratedResult.value;
  const missingHours =
    Number(currentLeaf.value.node.estimatedHours || 0) - Number(current.generatedHours || 0);
  if (missingHours < 0.5) return;
  processing.value = true;
  try {
    const completed = await useWbsApi().completeLeafTasks<Partial<GeneratedTasks>>(projectId.value, {
      leafNode: currentLeaf.value.node,
      nodePath: currentLeaf.value.path,
      existingTaskNames: (current.tasks || []).map((t) => String(t?.name || '')).filter(Boolean),
      missingHours,
      preferences: generationPreferences.value,
    });
    const added = (completed.tasks || []).map((t) => ({
      ...t,
      waveId: props.wave?._id,
      waveSliceId: currentLeaf.value?.sliceId,
    }));
    setCurrentTasks([...(current.tasks || []), ...added]);
    void runAutoAudit();
  } catch (error) {
    console.error('Erro ao completar tasks:', error);
    notify(`Erro ao gerar as missões que faltam: ${apiErrorMessage(error)}`, 'error');
  } finally {
    processing.value = false;
  }
}
// O modelo escolhido vale deste pacote em diante. Com missões em revisão, gera de novo sem usar o cache.
async function forgeWithModel(model: string) {
  modelSelectionDialogOpen.value = false;
  forgeModel.value = model;
  await generateCurrentLeaf(Boolean(currentGeneratedResult.value));
}

// User actions
async function handleRegenerate() {
  const ok = await askConfirm({
    title: 'Gerar de novo?',
    message: 'As missões deste pacote que estão em revisão serão substituídas.',
    confirmText: 'Gerar de novo',
  });
  if (!ok) return;
  await generateCurrentLeaf(true);
}
async function handleApproveAndContinue() {
  if (!currentGeneratedResult.value) return;
  approvedTasks.value.push(...currentGeneratedResult.value.tasks);
  accumulatedHours.value += currentGeneratedResult.value.generatedHours;
  const nextIndex = currentIndex.value + 1;
  currentGeneratedResult.value = null;

  // Generate next leaf as long as it exists (fixes skipping the last leaf).
  if (nextIndex < totalLeafs.value) {
    currentIndex.value = nextIndex;
    await generateCurrentLeaf();
    return;
  }

  // Completed all leafs.
  currentIndex.value = totalLeafs.value;
}
async function handleSaveAll() {
  // No último item (ou quando a onda tem um item só) as tarefas em revisão ainda não foram
  // "aprovadas": entram no salvamento junto com as já aprovadas.
  if (tasksToSaveCount.value === 0) {
    notify('Nenhuma missão para salvar.');
    return;
  }
  const totalApprovedHours =
    accumulatedHours.value + (currentGeneratedResult.value?.generatedHours || 0);
  const confirmMsg = buildSaveConfirmation(totalBudgetHours.value, totalApprovedHours);
  const ok = await askConfirm({
    title: `Salvar ${tasksToSaveCount.value} ${tasksToSaveCount.value === 1 ? 'missão' : 'missões'}?`,
    message: confirmMsg,
    confirmText: 'Salvar',
  });
  if (!ok) return;
  processing.value = true;
  try {
    const wbsApi = useWbsApi();
    const finalTasks = [...approvedTasks.value];
    if (currentGeneratedResult.value) finalTasks.push(...currentGeneratedResult.value.tasks);

    const payloadTasks = finalTasks.map((taskData) => ({
      ...taskData,
      project: taskData?.project ?? taskData?.projectId ?? projectId.value,
    }));

    await wbsApi.saveTasksBulk({
      tasks: payloadTasks,
      autoDependencies: {
        mode: 'heuristic-phases',
        relationship: 'FINISH_TO_START',
        reason: 'Auto: sequência WBS (detalhamento de onda)',
      },
    });

    // Vincula as tarefas salvas às fatias da onda e aplica os re-baselines feitos na revisão.
    const sliceHours = buildSliceHoursPayload(wbsUpdates.value);
    await wbsApi.commitWaveTasks(projectId.value, String(props.wave?._id), sliceHours);

    emit('complete', {
      totalTasks: finalTasks.length,
      totalHours: totalApprovedHours,
      budgetHours: totalBudgetHours.value,
      wbsUpdates: wbsUpdates.value,
    });
    isOpen.value = false;
  } catch (error) {
    console.error('Erro ao salvar as missões:', error);
    notify(`Erro ao salvar as missões: ${apiErrorMessage(error)}`, 'error');
  } finally {
    processing.value = false;
  }
}
async function handleCancel() {
  const approved = approvedTasks.value.length;
  if (approved > 0) {
    const ok = await askConfirm({
      title: 'Cancelar o detalhamento?',
      message: `${approved} ${approved === 1 ? 'missão aprovada será descartada' : 'missões aprovadas serão descartadas'}.`,
      confirmText: 'Descartar',
      cancelText: 'Continuar revisando',
      danger: true,
    });
    if (!ok) return;
  }
  emit('cancel');
  isOpen.value = false;
}
function openMicroTaskDialog(task: TaskLike) {
  selectedMicroTask.value = task;
  microTaskDialogOpen.value = true;
}
function openLeafDetailDialog(leafNode: LeafNode) {
  selectedLeafNode.value = leafNode;
  leafDetailDialogOpen.value = true;
}

watch(isOpen, (val) => {
  if (val) initializeLeafNodes();
});
</script>

<style scoped>
/* ---------- Forja: pergaminho emoldurado em carvalho ---------- */
.v-card.forge-card {
  border: 3px solid var(--guild-wood-mid);
  border-radius: 10px !important;
  background: radial-gradient(
    ellipse at 50% 30%,
    hsl(40, 70%, 92%) 0%,
    hsl(36, 50%, 82%) 100%
  ) !important;
  color: var(--guild-parchment-ink);
  box-shadow:
    inset 0 0 0 1px hsl(40, 60%, 55%),
    0 18px 48px rgba(20, 10, 4, 0.6) !important;
}

.forge-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.7rem 0.75rem 0.7rem 1rem;
  background: linear-gradient(180deg, hsl(24, 38%, 26%) 0%, hsl(20, 42%, 15%) 100%);
  border-bottom: 3px solid hsl(38, 60%, 42%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
}

.forge-emblem {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  flex: none;
  border-radius: 50%;
  font-size: 1.15rem;
  background:
    radial-gradient(circle at 35% 30%, rgba(255, 255, 255, 0.35), transparent 55%), var(--guild-wax-red);
  box-shadow:
    inset 0 -2px 4px rgba(0, 0, 0, 0.4),
    0 2px 4px rgba(0, 0, 0, 0.5);
}

.forge-titles {
  flex: 1;
  min-width: 0;
}

.forge-title {
  margin: 0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.2rem;
  font-weight: 400;
  color: hsl(40, 75%, 88%);
  text-shadow: 0 2px 3px rgba(0, 0, 0, 0.7);
}

.forge-subtitle {
  margin: 0;
  font-size: 0.74rem;
  color: hsl(36, 35%, 70%);
}

.forge-close {
  color: hsl(38, 45%, 80%) !important;
}

/* notas do mestre (auditoria) como bilhetes no pergaminho */
.forge-note {
  border-left: 4px solid currentColor;
  background: rgba(255, 252, 240, 0.75) !important;
}

.main-content-wrapper {
  max-height: calc(100vh - 340px);
  overflow-y: auto;
  overflow-x: hidden;
}
.content-grid {
  display: grid;
  grid-template-columns: 0.6fr 1.4fr;
  gap: 2rem;
  align-items: start;
}
@media (max-width: 1400px) {
  .content-grid {
    grid-template-columns: 0.5fr 1.5fr;
  }
}
@media (max-width: 1200px) {
  .content-grid {
    grid-template-columns: 1fr;
    gap: 1.5rem;
  }
  .main-content-wrapper {
    max-height: calc(100vh - 300px);
  }
}
</style>
