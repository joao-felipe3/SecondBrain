<template>
  <v-dialog v-model="isOpen" max-width="900" persistent scrollable style="height: 95vh">
    <v-card class="forge-card">
      <!-- Cabeçalho de madeira da forja -->
      <div class="forge-header">
        <span class="forge-emblem" aria-hidden="true">⚒️</span>
        <div class="forge-titles">
          <h2 class="forge-title">Forja de Missões · Onda {{ wave?.waveNumber ?? '' }}</h2>
          <p class="forge-subtitle">Cada pacote da onda é forjado em missões de 1 a 4 pomodoros</p>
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
        @cancel="handleCancel"
        @regenerate="handleRegenerate"
        @open-model-selection="modelSelectionDialogOpen = true"
        @open-resolution="resolutionDialogOpen = true"
        @approve-and-continue="handleApproveAndContinue"
        @save-all="handleSaveAll"
      />

      <ModelSelectionDialog
        v-model="modelSelectionDialogOpen"
        :processing="processing"
        @regenerate="regenerateWithModel"
      />

      <ResolutionDialog
        v-model="resolutionDialogOpen"
        :project-id="project._id"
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
import { ref, computed, watch } from 'vue';
import type { PropType } from 'vue';
import { useNuxtApp } from '#app';
import { notify } from '~/composables/ui/useNotice';
import { askConfirm } from '~/composables/ui/useConfirm';
import { buildAuditResolution } from '~/composables/features/useConversionHelpers';
import { buildSliceHoursPayload } from '~/composables/features/useWaveHorizon';
import type { LeafNode, ResolutionPayload } from '~/composables/features/useConversionHelpers';
import WBSTreeVisualization from '~/components/features/projects/visualization/WBSTreeVisualization.vue';
import ConversionProgressHeader from './conversion/ConversionProgressHeader.vue';
import LeafNodesList from './conversion/LeafNodesList.vue';
import LeafDetailsPanel from './conversion/LeafDetailsPanel.vue';
import ConversionActions from './conversion/ConversionActions.vue';
import ModelSelectionDialog from './conversion/ModelSelectionDialog.vue';
import ResolutionDialog from './conversion/ResolutionDialog.vue';
import MicroTaskPaperDialog from './conversion/MicroTaskPaperDialog.vue';
import LeafNodePaperDialog from './conversion/LeafNodePaperDialog.vue';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  project: { type: Object as PropType<any>, default: null },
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
const currentGeneratedResult = ref<any>(null);
const processing = ref(false);
// Auditoria automática do pacote atual (roda ao fim de cada geração)
const autoAudit = ref<any>(null);
const autoAuditing = ref(false);
const approvedTasks = ref<any[]>([]);
const accumulatedHours = ref(0);

const modelSelectionDialogOpen = ref(false);
const resolutionDialogOpen = ref(false);
const microTaskDialogOpen = ref(false);
const selectedMicroTask = ref<any>(null);
const leafDetailDialogOpen = ref(false);
const selectedLeafNode = ref<any>(null);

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
  const budget = currentLeaf.value.node.estimatedHours;
  const generated = currentGeneratedResult.value.generatedHours;
  return budget > 0 ? ((generated - budget) / budget) * 100 : 0;
});
const differenceClass = computed(() => {
  const d = differencePercentage.value;
  if (d > 50) return 'text-error font-weight-bold text-h6';
  if (d > 20) return 'text-error font-weight-bold';
  if (d > 10) return 'text-warning';
  if (d < -10) return 'text-info';
  return 'text-success';
});
const budgetAlertType = computed(() => {
  const d = differencePercentage.value;
  if (d > 50) return 'error';
  if (d > 20) return 'warning';
  return 'info';
});

// Task de-dupe / prune helpers
function summarizeTasks(tasks: any[]) {
  const pomodoros = tasks.reduce((sum, t) => sum + (t.pomodorosPlanned || 1), 0);
  return { pomodoros, hours: pomodoros * 0.5 };
}
function roundToHalfHour(hours: number) {
  return Math.max(0, Math.round(hours * 2) / 2);
}
function pruneByPriority(tasks: any[], targetPomodoros: number) {
  const working = [...tasks].map((t) => ({ ...t }));
  working.sort((a, b) => {
    const pa = Number(a.priority) || 4;
    const pb = Number(b.priority) || 4;
    if (pa !== pb) return pb - pa;
    return (Number(b.pomodorosPlanned) || 1) - (Number(a.pomodorosPlanned) || 1);
  });
  let total = summarizeTasks(working).pomodoros;
  if (total <= targetPomodoros) return { tasks: working, changed: false, reason: 'Dentro do orcamento' };
  let idx = 0;
  while (total > targetPomodoros && working.length > 0) {
    const task = working[idx % working.length];
    if ((task.pomodorosPlanned || 1) > 1) {
      task.pomodorosPlanned -= 1;
      total -= 1;
      idx++;
      continue;
    }
    if (working.length > 1) {
      total -= task.pomodorosPlanned || 1;
      working.splice(idx % working.length, 1);
    } else break;
  }
  return { tasks: working, changed: true, reason: 'Podado pelas menores prioridades' };
}
function normalizeTaskKey(name: string): string {
  const raw = String(name || '')
    .trim()
    .toLowerCase();
  const hasDuolingo = /\bduolingo\b/.test(raw);
  if (hasDuolingo) {
    const r = raw.match(/li[c][o]es\s*(\d+)\s*[-]\s*(\d+)/i);
    if (r) return `duolingo:lessons:${r[1]}-${r[2]}`;
    const u = raw.match(/unidade\s*(\d+)/i);
    if (u) return `duolingo:unit:${u[1]}`;
    const g = raw.match(/\b(\d+)\s*li[c][o]es\b/i);
    if (g) return `duolingo:lessons:count:${g[1]}`;
  }
  return raw
    .replace(/\(\s*\d+\s*\/\s*\d+\s*\)\s*$/g, '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function dedupeRepeatedTasks(tasks: any[]) {
  const kept: any[] = [];
  const byKey = new Map<string, any>();
  let removed = 0;
  const rankType = (type: any) =>
    (({ practice: 5, produce: 4, test: 3, consolidate: 2, prepare: 1 }) as Record<string, number>)[
      String(type || '')
        .trim()
        .toLowerCase()
    ] ?? 0;
  for (const t of tasks || []) {
    const key = normalizeTaskKey(String(t?.name || ''));
    if (!key) {
      kept.push(t);
      continue;
    }
    const existing = byKey.get(key);
    if (!existing) {
      const clone = { ...t };
      byKey.set(key, clone);
      kept.push(clone);
      continue;
    }
    removed += 1;
    if (Number(t?.priority ?? 4) < Number(existing?.priority ?? 4)) existing.priority = t.priority;
    existing.pomodorosPlanned = Math.max(
      1,
      Math.min(6, Math.max(Number(existing?.pomodorosPlanned ?? 1), Number(t?.pomodorosPlanned ?? 1))),
    );
    if (rankType(t?.microTaskType) > rankType(existing?.microTaskType))
      existing.microTaskType = t?.microTaskType;
  }
  return { tasks: kept, removed };
}

// Mutation helpers
function applyRebaseline(newHours: number, reason: string) {
  if (!currentLeaf.value) return;
  const oldHours = Number(currentLeaf.value.node.estimatedHours || 0);
  const rounded = roundToHalfHour(newHours);
  currentLeaf.value.node.estimatedHours = rounded;
  leafNodes.value[currentIndex.value].node.estimatedHours = rounded;
  wbsUpdates.value.push({
    nodeId: currentLeaf.value.node._id,
    sliceId: currentLeaf.value.sliceId,
    path: currentLeaf.value.path,
    oldEstimatedHours: oldHours,
    newEstimatedHours: rounded,
    reason,
  });
}
function applyDedupeOnly() {
  if (!currentGeneratedResult.value) return;
  const deduped = dedupeRepeatedTasks(currentGeneratedResult.value.tasks || []);
  const summary = summarizeTasks(deduped.tasks);
  currentGeneratedResult.value = {
    ...currentGeneratedResult.value,
    tasks: deduped.tasks,
    generatedHours: summary.hours,
    pomodorosGenerated: summary.pomodoros,
    dedupeRemoved: deduped.removed,
  };
  leafNodes.value[currentIndex.value].generatedTasks = deduped.tasks;
  leafNodes.value[currentIndex.value].generatedHours = summary.hours;
}
function applySimplifyToBudget() {
  if (!currentGeneratedResult.value || !currentLeaf.value) return;
  const targetPomodoros = Math.round(Number(currentLeaf.value.node.estimatedHours || 0) * 2);
  const deduped = dedupeRepeatedTasks(currentGeneratedResult.value.tasks || []);
  const adjusted = pruneByPriority(deduped.tasks, targetPomodoros);
  const summary = summarizeTasks(adjusted.tasks);
  currentGeneratedResult.value = {
    ...currentGeneratedResult.value,
    tasks: adjusted.tasks,
    generatedHours: summary.hours,
    pomodorosGenerated: summary.pomodoros,
    dedupeRemoved: (currentGeneratedResult.value.dedupeRemoved || 0) + deduped.removed,
  };
  leafNodes.value[currentIndex.value].generatedTasks = adjusted.tasks;
  leafNodes.value[currentIndex.value].generatedHours = summary.hours;
}
function applySimplifyToTargetHours(targetHours: number, estimateUpdateReason?: string) {
  if (!currentGeneratedResult.value || !currentLeaf.value) return;
  const hours = Math.max(0, Number(targetHours || 0));
  const deduped = dedupeRepeatedTasks(currentGeneratedResult.value.tasks || []);
  const adjusted = pruneByPriority(deduped.tasks, Math.round(hours * 2));
  const summary = summarizeTasks(adjusted.tasks);
  currentGeneratedResult.value = {
    ...currentGeneratedResult.value,
    tasks: adjusted.tasks,
    generatedHours: summary.hours,
    pomodorosGenerated: summary.pomodoros,
    dedupeRemoved: (currentGeneratedResult.value.dedupeRemoved || 0) + deduped.removed,
  };
  leafNodes.value[currentIndex.value].generatedTasks = adjusted.tasks;
  leafNodes.value[currentIndex.value].generatedHours = summary.hours;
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
    const { $api } = useNuxtApp() as any;
    if (!props.wave?._id) return;
    const response = await $api.get(
      `/projects/${props.project._id}/waves/${props.wave._id}/detail-items`,
    );
    leafNodes.value = response.data.items;
    wbsUpdates.value = [];
    currentIndex.value = 0;
    approvedTasks.value = [];
    accumulatedHours.value = 0;
    console.log(`Fatias a detalhar: ${leafNodes.value.length}`);
    if (leafNodes.value.length === 0) {
      notify('Esta onda não tem fatias pendentes de detalhamento.');
      isOpen.value = false;
      return;
    }
    await generateCurrentLeaf();
  } catch (error: any) {
    console.error('Erro ao inicializar leafs:', error);
    notify(
      `Erro ao preparar o detalhamento da onda: ${error?.response?.data?.message || error.message}`,
      'error',
    );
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
    const { $api } = useNuxtApp() as any;
    const response = await $api.post(`/projects/${props.project._id}/wbs/audit-leaf-discrepancy`, {
      leafNode: leaf.node,
      nodePath: leaf.path,
      generatedHours: result.generatedHours,
      tasks: (result.tasks || []).map((t: any) => ({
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
    if (currentIndex.value === leafIndex) autoAudit.value = response.data;
  } catch (error: any) {
    console.warn('Auditoria automática falhou:', error?.response?.data?.message || error.message);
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
async function requestSliceTasks(preferences: Record<string, unknown>) {
  const { $api } = useNuxtApp() as any;
  const prefetchSliceIds = leafNodes.value
    .slice(currentIndex.value + 1, currentIndex.value + 3)
    .map((l) => l.sliceId)
    .filter(Boolean);
  return $api.post(
    `/projects/${props.project._id}/waves/${props.wave?._id}/slices/${currentLeaf.value?.sliceId}/generate-tasks`,
    { preferences, prefetchSliceIds },
  );
}

// `fresh` ignora o cache do servidor: sem isso, "Regenerar" devolve exatamente as mesmas tarefas.
async function generateCurrentLeaf(fresh = false) {
  if (!currentLeaf.value) return;
  processing.value = true;
  currentGeneratedResult.value = null;
  autoAudit.value = null;
  try {
    const response = await requestSliceTasks(
      fresh ? { ...props.preferences, regenerateNonce: String(Date.now()) } : props.preferences,
    );
    currentGeneratedResult.value = response.data;
    leafNodes.value[currentIndex.value].generatedTasks = response.data.tasks;
    leafNodes.value[currentIndex.value].generatedHours = response.data.generatedHours;
    console.log(`Tasks geradas:${response.data.tasks.length} para "${currentLeaf.value.node.name}"`);
    void runAutoAudit();
  } catch (error: any) {
    console.error('Erro ao gerar as missões:', error);
    notify(`Erro ao gerar as missões: ${error?.response?.data?.message || error.message}`, 'error');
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
    const { $api } = useNuxtApp() as any;
    const response = await $api.post(`/projects/${props.project._id}/wbs/complete-leaf-tasks`, {
      leafNode: currentLeaf.value.node,
      nodePath: currentLeaf.value.path,
      existingTaskNames: (current.tasks || []).map((t: any) => String(t?.name || '')).filter(Boolean),
      missingHours,
      preferences: props.preferences,
    });
    const added = (response.data.tasks || []).map((t: any) => ({
      ...t,
      waveId: props.wave?._id,
      waveSliceId: currentLeaf.value?.sliceId,
    }));
    const tasks = [...(current.tasks || []), ...added];
    const summary = summarizeTasks(tasks);
    currentGeneratedResult.value = {
      ...current,
      tasks,
      generatedHours: summary.hours,
      pomodorosGenerated: summary.pomodoros,
    };
    leafNodes.value[currentIndex.value].generatedTasks = tasks;
    leafNodes.value[currentIndex.value].generatedHours = summary.hours;
    void runAutoAudit();
  } catch (error: any) {
    console.error('Erro ao completar tasks:', error);
    notify(
      `Erro ao gerar as missões que faltam: ${error?.response?.data?.message || error.message}`,
      'error',
    );
  } finally {
    processing.value = false;
  }
}
async function regenerateWithModel(model: string) {
  if (!currentLeaf.value) return;
  processing.value = true;
  currentGeneratedResult.value = null;
  autoAudit.value = null;
  try {
    const response = await requestSliceTasks({ ...props.preferences, modelOverride: model });
    currentGeneratedResult.value = response.data;
    leafNodes.value[currentIndex.value].generatedTasks = response.data.tasks;
    leafNodes.value[currentIndex.value].generatedHours = response.data.generatedHours;
    console.log(`Tasks geradas com ${model}: ${response.data.tasks.length}`);
    void runAutoAudit();
    modelSelectionDialogOpen.value = false;
  } catch (error: any) {
    console.error('Erro ao gerar tasks com modelo:', error);
    notify(`Erro ao gerar as missões: ${error?.response?.data?.message || error.message}`, 'error');
    modelSelectionDialogOpen.value = false;
  } finally {
    processing.value = false;
  }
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
  const budgetExceeded = totalApprovedHours - totalBudgetHours.value;
  const exceedPct = totalBudgetHours.value > 0 ? (budgetExceeded / totalBudgetHours.value) * 100 : 0;
  const confirmMsg = [
    `Orçamento da WBS: ${totalBudgetHours.value.toFixed(1)}h`,
    `Horas aprovadas: ${totalApprovedHours.toFixed(1)}h`,
    `Diferença: ${budgetExceeded >= 0 ? '+' : ''}${budgetExceeded.toFixed(1)}h (${exceedPct >= 0 ? '+' : ''}${exceedPct.toFixed(0)}%)`,
    exceedPct > 20 ? '\nAtenção: o orçamento foi bastante ultrapassado.' : '',
  ]
    .join('\n')
    .trim();
  const ok = await askConfirm({
    title: `Salvar ${tasksToSaveCount.value} ${tasksToSaveCount.value === 1 ? 'missão' : 'missões'}?`,
    message: confirmMsg,
    confirmText: 'Salvar',
  });
  if (!ok) return;
  processing.value = true;
  try {
    const { $api } = useNuxtApp() as any;
    const projectId = props.project?._id;
    const finalTasks = [...approvedTasks.value];
    if (currentGeneratedResult.value) finalTasks.push(...currentGeneratedResult.value.tasks);

    const payloadTasks = finalTasks.map((taskData: any) => ({
      ...taskData,
      project: taskData?.project ?? taskData?.projectId ?? projectId,
    }));

    const bulkResp = await $api.post('/tasks/bulk', {
      tasks: payloadTasks,
      autoDependencies: {
        mode: 'heuristic-phases',
        relationship: 'FINISH_TO_START',
        reason: 'Auto: sequência WBS (detalhamento de onda)',
      },
    });

    console.log(
      `Tasks salvas: ${bulkResp?.data?.insertedCount ?? finalTasks.length} | deps auto: ${bulkResp?.data?.autoDependenciesCreatedOrUpdated ?? 0}`,
    );
    // Vincula as tarefas salvas às fatias da onda e aplica os re-baselines feitos na revisão.
    const sliceHours = buildSliceHoursPayload(wbsUpdates.value);
    await $api.post(`/projects/${projectId}/waves/${props.wave?._id}/commit-tasks`, { sliceHours });

    emit('complete', {
      totalTasks: finalTasks.length,
      totalHours: totalApprovedHours,
      budgetHours: totalBudgetHours.value,
      wbsUpdates: wbsUpdates.value,
    });
    isOpen.value = false;
  } catch (error: any) {
    console.error('Erro ao salvar as missões:', error);
    notify(`Erro ao salvar as missões: ${error?.response?.data?.message || error.message}`, 'error');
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
function openMicroTaskDialog(task: any) {
  selectedMicroTask.value = task;
  microTaskDialogOpen.value = true;
}
function openLeafDetailDialog(leafNode: any) {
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
