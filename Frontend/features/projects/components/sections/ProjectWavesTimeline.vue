<template>
  <div class="section-header">
    <div>
      <div class="header-actions">
        <v-btn
          size="small"
          variant="outlined"
          rounded="pill"
          prepend-icon="mdi-waveform"
          @click="generateWaves"
          :loading="loading"
        >
          {{ waves.length > 0 ? 'Replanejar Ondas' : 'Planejar Ondas' }}
        </v-btn>
        <v-btn
          v-if="waves.length > 0"
          size="small"
          variant="tonal"
          rounded="pill"
          prepend-icon="mdi-calendar-sync-outline"
          color="primary"
          :loading="replanningDeadlines"
          @click="replanTaskDeadlines"
        >
          Replanejar Prazos
        </v-btn>
      </div>
      <div v-if="waves.length > 0" class="header-meta">
        <span>{{ waves.length }} ondas</span>
        <span>Ativa: {{ activeWaveLabel }}</span>
        <span>Próxima: {{ nextPlannedWaveLabel }}</span>
      </div>
    </div>
  </div>

  <v-alert v-if="nextWaveToDetail" type="info" variant="tonal" density="compact" class="mb-3">
    A onda atual está {{ Math.round(currentWaveProgress * 100) }}% concluída. Hora de detalhar a Onda
    {{ nextWaveToDetail.waveNumber }} em micro-tarefas.
    <template #append>
      <v-btn size="small" variant="flat" color="primary" @click="openDetailDialog(nextWaveToDetail)">
        Detalhar
      </v-btn>
    </template>
  </v-alert>

  <div v-if="waves.length > 0" class="timeline-shell">
    <div class="timeline">
      <template v-for="row in timelineItems" :key="row.id">
        <!-- Faixa recolhida: ondas distantes resumidas por trimestre (clique para abrir) -->
        <button
          v-if="row.kind === 'band'"
          type="button"
          class="wave-band"
          :class="{ 'wave-band--open': row.expanded }"
          :aria-expanded="row.expanded"
          @click="toggleBand(row.id)"
        >
          <v-icon size="16" class="wave-band-chevron">mdi-chevron-right</v-icon>
          <span class="wave-band-title">{{ row.title }}</span>
          <span class="wave-band-subtitle">{{ row.subtitle }}</span>
          <span class="wave-band-sea" aria-hidden="true" />
        </button>
        <div
          v-else
          class="timeline-row"
          :class="{
            'timeline-row--compact': row.compact,
            'timeline-row--active': !row.compact,
            'timeline-row--in-band': row.inBand,
          }"
        >
          <div
            v-for="entry in row.waves"
            :key="entry.wave._id"
            class="wave-item"
            :class="[
              `wave-status-${entry.wave.status}`,
              {
                'wave-current': entry.index === progressiveWaveIndex,
                'wave-future': isFutureWave(entry.index, entry.wave.status),
                'wave-compact': isWaveCompact(entry.wave),
                'wave-has-tasks': entry.wave.taskIds.length > 0,
                'wave-no-tasks': entry.wave.taskIds.length === 0,
              },
            ]"
            @click="selectWave(entry.wave)"
          >
            <v-tooltip location="top" open-delay="120" max-width="320">
              <template #activator="{ props: tooltipProps }">
                <div class="wave-surface" v-bind="tooltipProps">
                  <div class="wave-marker-wrap">
                    <div v-if="!isWaveCompact(entry.wave)" class="wave-connector"></div>
                    <svg
                      v-else
                      class="wave-connector-wave"
                      viewBox="0 0 100 28"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <!-- Onda quebrando para a direita (sentido do tempo): costas que sobem, crista que
                         se enrola em caracol, tubo com linhas de fluxo e a água assentando depois -->
                      <path
                        class="wave-water"
                        d="M 0 20 C 12 20 22 18 31 13 C 39 8.5 45 3 55 2.5 C 64 2 71 6 72.5 11 C 73.6 14.8 71 17.5 68 18.5 C 76 20.5 88 19.5 100 20 L 100 25 L 0 25 Z"
                      />
                      <path
                        class="wave-barrel"
                        d="M 72.5 11 C 73.6 14.8 71 17.5 68 18.5 C 62 17.5 56.5 13 56 7.5 C 61 5.5 69 6 72.5 11 Z"
                      />
                      <path
                        class="wave-outline"
                        d="M 0 20 C 12 20 22 18 31 13 C 39 8.5 45 3 55 2.5 C 64 2 71 6 72.5 11 C 73.6 14.8 70.6 17 68 15.6 C 66 14.5 66.4 11.8 68.6 11.6"
                      />
                      <path
                        class="wave-flow"
                        d="M 88 20.2 C 80 20.4 73 21 66.5 19.6 C 59.5 18 55 12.5 55.8 7.6 M 64 21.6 C 58 20.6 52.5 16.2 51.8 10.8 M 20 21.4 C 28 19.6 35.5 14 42 8.6"
                      />
                      <path class="wave-surface-line" d="M 68 18.6 C 76 20.6 88 19.6 100 20" />
                      <path class="wave-foam" d="M 46.5 4.6 C 52 2.9 59 2.6 64.5 4" />
                      <path
                        class="wave-spray"
                        d="M 74.8 8.6 L 74.9 8.5 M 76.6 6.2 L 76.7 6.1 M 73.4 5.2 L 73.5 5.1 M 78 9.6 L 78.1 9.5"
                      />
                    </svg>
                    <div class="wave-marker">
                      <v-icon size="18">
                        {{ getWaveIcon(entry.wave.status) }}
                      </v-icon>
                    </div>
                  </div>

                  <div class="wave-label">
                    <p class="wave-title">Onda {{ entry.wave.waveNumber }}</p>
                    <p v-if="isPhone || !isWaveCompact(entry.wave)" class="wave-subtitle">
                      {{ formatDate(entry.wave.startDate) }} - {{ formatDate(entry.wave.endDate) }}
                    </p>
                  </div>

                  <div v-if="isPhone || !isWaveCompact(entry.wave)" class="wave-footer">
                    <v-chip
                      size="x-small"
                      label
                      class="wave-status-chip"
                      :class="`status-${entry.wave.status}`"
                    >
                      {{ getWaveStatusLabel(entry.wave.status) }}
                    </v-chip>

                    <div class="wave-tasks-count">
                      {{ waveCountLabel(entry.wave) }}
                    </div>
                  </div>
                </div>
              </template>

              <div class="wave-tooltip">
                <div class="tooltip-title">Onda {{ entry.wave.waveNumber }}</div>
                <div class="tooltip-line">Status: {{ getWaveStatusLabel(entry.wave.status) }}</div>
                <div class="tooltip-line">
                  Período: {{ formatDate(entry.wave.startDate) }} - {{ formatDate(entry.wave.endDate) }}
                </div>
                <div v-if="entry.wave.slices?.length" class="tooltip-line">
                  Fatias: {{ entry.wave.slices.length }} ({{
                    detailedSlicesCount(entry.wave)
                  }}
                  detalhadas) · {{ waveSliceHours(entry.wave) }}h
                </div>
                <div class="tooltip-line">Tarefas: {{ entry.wave.taskIds.length }}</div>
                <div v-if="entry.wave.description" class="tooltip-description">
                  {{ entry.wave.description }}
                </div>
              </div>
            </v-tooltip>
          </div>
        </div>
      </template>
    </div>
  </div>

  <div v-if="waves.length > 0" class="timeline-legend">
    <div class="legend-item">
      <span class="legend-dot planned"></span>
      <span>Planejada</span>
    </div>
    <div class="legend-item">
      <span class="legend-dot active"></span>
      <span>Ativa</span>
    </div>
    <div class="legend-item">
      <span class="legend-dot completed"></span>
      <span>Concluída</span>
    </div>
    <div class="legend-item">
      <span class="legend-dot has-tasks"></span>
      <span>Com tarefas</span>
    </div>
    <div class="legend-item">
      <span class="legend-dot no-tasks"></span>
      <span>Sem tarefas</span>
    </div>
  </div>

  <!-- Dialog com Detalhes da Onda Selecionada: carta da onda em pergaminho -->
  <v-dialog v-model="showWaveDialog" max-width="600" scrollable no-click-animation persistent>
    <v-card v-if="selectedWave" class="wave-dialog-card">
      <div class="wave-card-header">
        <span class="wave-card-seal" aria-hidden="true">🌊</span>
        <h2 class="wave-card-title">Onda {{ selectedWave.waveNumber }}</h2>
        <span class="wave-card-status" :class="`is-${selectedWave.status}`">
          {{ getWaveStatusLabel(selectedWave.status) }}
        </span>
        <v-spacer />
        <v-btn
          icon="mdi-close"
          size="small"
          variant="text"
          class="wave-card-close"
          aria-label="Fechar"
          @click="showWaveDialog = false"
        />
      </div>

      <v-card-text class="wave-card-body">
        <div class="wave-card-facts">
          <div>
            <span class="fact-label">Período</span>
            <span class="fact-value">
              {{ formatDate(selectedWave.startDate) }} – {{ formatDate(selectedWave.endDate) }}
            </span>
          </div>
          <div>
            <span class="fact-label">Missões</span>
            <span class="fact-value">{{ selectedWave.taskIds.length }} forjadas</span>
          </div>
        </div>

        <div v-if="selectedWave.description" class="wave-card-focus">
          <span class="fact-label">Foco da onda</span>
          <p>{{ selectedWave.description }}</p>
        </div>

        <div v-if="selectedWave.slices?.length" class="wave-card-section">
          <h3 class="wave-card-section-title">📜 Pacotes desta onda</h3>
          <ul class="wave-card-slices">
            <li v-for="slice in selectedWave.slices" :key="slice._id" class="slice-item">
              <div class="slice-text">
                <span class="slice-name">{{
                  slice.sliceCount > 1
                    ? `${slice.packageName} (${slice.sliceIndex}/${slice.sliceCount})`
                    : slice.packageName
                }}</span>
                <span class="slice-goal">{{ slice.goal }}</span>
              </div>
              <span class="slice-hours">{{ slice.hours }}h</span>
              <span class="slice-status" :class="{ 'is-detailed': slice.status === 'detailed' }">
                {{
                  slice.status === 'detailed'
                    ? `${slice.taskIds.length} ${slice.taskIds.length === 1 ? 'missão' : 'missões'}`
                    : 'A forjar'
                }}
              </span>
            </li>
          </ul>
        </div>

        <div v-if="!isSelectedWaveFuture" class="wave-card-section">
          <h3 class="wave-card-section-title">⚔️ Missões forjadas</h3>
          <ul v-if="selectedWaveTasks.length > 0" class="wave-card-slices">
            <li v-for="task in selectedWaveTasks" :key="task._id" class="wave-task-row">
              <div class="slice-text">
                <span class="slice-name">{{ task.name }}</span>
                <span class="slice-goal">{{
                  task.deadline ? `Prazo: ${formatDate(task.deadline)}` : 'Sem prazo definido'
                }}</span>
              </div>
              <span class="slice-hours">{{ estimateTaskHours(task).toFixed(1) }}h</span>
            </li>
          </ul>
          <p v-else class="wave-card-empty">Nenhuma missão forjada para esta onda ainda.</p>
        </div>

        <!-- Por que ainda não dá para detalhar (em vez de esconder o botão) -->
        <p v-if="selectedWaveLockReason" class="wave-card-lock">
          <v-icon size="16">mdi-lock-outline</v-icon>
          {{ selectedWaveLockReason }}
        </p>
      </v-card-text>

      <div class="wave-card-actions">
        <v-btn
          v-if="selectedWave.status === 'planned'"
          variant="flat"
          class="guild-btn guild-btn--wood"
          prepend-icon="mdi-flag-variant"
          @click="activateWave(selectedWave._id)"
        >
          Ativar onda
        </v-btn>
        <v-btn
          v-else-if="selectedWave.status === 'active'"
          variant="flat"
          class="guild-btn guild-btn--wood"
          prepend-icon="mdi-check-decagram"
          @click="completeWave(selectedWave._id)"
        >
          Marcar como concluída
        </v-btn>
        <v-spacer />
        <v-btn
          v-if="canRegenerateWave(selectedWave)"
          variant="flat"
          class="guild-btn guild-btn--wood regenerate-wave"
          prepend-icon="mdi-refresh"
          :loading="regeneratingWave"
          @click="regenerateWave(selectedWave)"
        >
          Regenerar tarefas
        </v-btn>
        <v-btn
          v-if="pendingSlicesCount(selectedWave) > 0"
          variant="flat"
          class="guild-btn guild-btn--gold"
          :prepend-icon="canDetailWave(selectedWave) ? 'mdi-anvil' : 'mdi-lock-outline'"
          :disabled="!canDetailWave(selectedWave)"
          :title="selectedWaveLockReason || undefined"
          @click="openDetailDialog(selectedWave)"
        >
          Detalhar Onda ({{ pendingSlicesCount(selectedWave) }})
        </v-btn>
      </div>
    </v-card>
  </v-dialog>

  <!-- Sem ondas -->
  <v-empty-state
    v-if="waves.length === 0"
    icon="mdi-wave"
    title="Nenhuma onda planejada"
    text="Clique em 'Planejar Ondas' para dividir os pacotes da WBS em ondas. As micro-tarefas são geradas onda a onda."
    class="mt-4"
  />

  <InteractiveConversionDialog
    v-model="showDetailDialog"
    :project="{ _id: projectId }"
    :wave="detailWave"
    @complete="onDetailComplete"
  />
</template>

<script setup lang="ts">
import { apiErrorMessage, apiRequest } from '~/composables/api/http';
import { ref, computed, onMounted } from 'vue';
import type { Ref } from 'vue';
import InteractiveConversionDialog from '~/features/projects/components/dialogs/InteractiveConversionDialog.vue';
import { notify } from '~/composables/ui/useNotice';
import { askConfirm } from '~/composables/ui/useConfirm';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import {
  canDetailWave as canDetailWaveIn,
  horizonWaveIds as computeHorizonWaveIds,
  nextWaveToDetail as computeNextWaveToDetail,
  detailLockReason,
  pendingSlicesCount,
  waveProgress,
} from '~/features/projects/composables/useWaveHorizon';
import {
  ACTIVE_LINE_WAVE_COUNT,
  buildWaveTimeline,
} from '~/features/projects/composables/useWaveTimelineLayout';

interface WaveSlice {
  _id: string;
  wbsNodeId: string;
  wbsPath: string;
  packageName: string;
  sliceIndex: number;
  sliceCount: number;
  goal: string;
  hours: number;
  status: 'planned' | 'detailed';
  taskIds: string[];
}

interface ProjectWave {
  _id: string;
  projectId: string;
  waveNumber: number;
  startDate: string;
  endDate: string;
  status: 'planned' | 'active' | 'completed';
  taskIds: string[];
  description?: string;
  createdAt: string;
  /** Fatias de pacotes WBS (vazio em ondas antigas, criadas a partir de tarefas). */
  slices?: WaveSlice[];
}

interface ProjectTask {
  _id: string;
  name: string;
  deadline?: string;
  isConcluded?: boolean;
  pomodorosPlanned?: number;
  pomodorosDid?: number;
  pertExpectedMinutes?: number;
  createdAt?: string;
}

interface ReplanTaskDeadlinesResponse {
  updatedCount: number;
  skippedConcludedCount: number;
  waveCount: number;
  summaries: Array<{
    waveNumber: number;
    updatedTasks: number;
    skippedConcludedTasks: number;
    effectiveStartDate: string | null;
    effectiveEndDate: string | null;
  }>;
}

const props = defineProps<{
  projectId: string;
  /** Chamado antes de planejar (ex.: salvar a WBS). Retornar false cancela o planejamento. */
  beforePlan?: () => Promise<boolean>;
  /** Quando preenchido, o planejamento fica bloqueado e o motivo é exibido. */
  planDisabledReason?: string;
}>();

/** no celular as ondas são uma lista: todas mostram datas e horas */
const { isPhone } = usePhoneLayout();
const waves: Ref<ProjectWave[]> = ref([]);
const selectedWave: Ref<ProjectWave | null> = ref(null);
const projectTasks: Ref<ProjectTask[]> = ref([]);
const loading = ref(false);
const showWaveDialog = ref(false);
const replanningDeadlines = ref(false);
const showDetailDialog = ref(false);
const detailWave: Ref<ProjectWave | null> = ref(null);

/** Horizonte de detalhamento: a onda atual (ativa ou primeira não concluída) e a seguinte. */
const horizonWaveIds = computed(() => computeHorizonWaveIds(waves.value));
const activeLineStartIndex = computed(() => {
  const activeIndex = waves.value.findIndex((wave) => wave.status === 'active');
  const currentIndex =
    activeIndex >= 0 ? activeIndex : waves.value.findIndex((wave) => wave.status !== 'completed');
  return currentIndex < 0
    ? -1
    : Math.floor(currentIndex / ACTIVE_LINE_WAVE_COUNT) * ACTIVE_LINE_WAVE_COUNT;
});
const activeLineWaveIds = computed(() => {
  const lineStart = activeLineStartIndex.value;
  return lineStart < 0
    ? []
    : waves.value.slice(lineStart, lineStart + ACTIVE_LINE_WAVE_COUNT).map((wave) => wave._id);
});
// Faixas de trimestre abertas pelo usuário (as distantes começam recolhidas)
const expandedBands = ref<Set<string>>(new Set());
const toggleBand = (id: string) => {
  const next = new Set(expandedBands.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expandedBands.value = next;
};
const timelineItems = computed(() =>
  buildWaveTimeline(waves.value, activeLineStartIndex.value, expandedBands.value),
);
const isWaveCompact = (wave: ProjectWave) =>
  wave.status === 'completed' || !activeLineWaveIds.value.includes(wave._id);

const detailedSlicesCount = (wave: ProjectWave) =>
  (wave.slices || []).filter((slice) => slice.status === 'detailed').length;
const waveSliceHours = (wave: ProjectWave) =>
  Math.round((wave.slices || []).reduce((sum, slice) => sum + slice.hours, 0) * 10) / 10;
const canDetailWave = (wave: ProjectWave | null) => canDetailWaveIn(wave, waves.value);
/** Motivo de a onda selecionada ainda não poder ser detalhada (o botão fica travado, não some). */
const selectedWaveLockReason = computed(() => detailLockReason(selectedWave.value, waves.value));
const waveCountLabel = (wave: ProjectWave) =>
  wave.slices?.length ? `${waveSliceHours(wave)}h` : String(wave.taskIds.length);

const currentWaveProgress = computed(() =>
  waveProgress(
    waves.value.find((w) => w._id === horizonWaveIds.value[0]),
    projectTasks.value,
  ),
);

/** Sugere detalhar a próxima onda quando a atual passou de 70%. */
const nextWaveToDetail = computed(() => computeNextWaveToDetail(waves.value, projectTasks.value));

const openDetailDialog = (wave: ProjectWave) => {
  detailWave.value = wave;
  showWaveDialog.value = false;
  showDetailDialog.value = true;
};

/** Só as ondas do horizonte que já têm fatias detalhadas podem ser refeitas. */
const canRegenerateWave = (wave: ProjectWave | null) =>
  !!wave &&
  horizonWaveIds.value.includes(wave._id) &&
  (wave.slices || []).some((slice) => slice.status === 'detailed');

const regeneratingWave = ref(false);
const regenerateWave = async (wave: ProjectWave) => {
  const ok = await askConfirm({
    title: `Regenerar as tarefas da onda ${wave.waveNumber}?`,
    message:
      'As tarefas que ainda não foram feitas nem começadas serão apagadas e geradas de novo, com prazos ' +
      'distribuídos ao longo da onda. O que já foi concluído ou iniciado fica.',
    confirmText: 'Regenerar',
    danger: true,
  });
  if (!ok) return;
  regeneratingWave.value = true;
  try {
    const response = await apiRequest<{ message: string }>(
      `/projects/${props.projectId}/waves/${wave._id}/reset-detail`,
      { method: 'POST' },
    );
    await refreshProjectData();
    notify(response.message);
    const fresh = waves.value.find((w) => w._id === wave._id);
    if (fresh && pendingSlicesCount(fresh) > 0) openDetailDialog(fresh);
  } catch (error) {
    console.error('Erro ao regenerar a onda:', error);
    notify('Não foi possível regenerar as tarefas da onda.', 'error');
  } finally {
    regeneratingWave.value = false;
  }
};

const onDetailComplete = async () => {
  await refreshProjectData();
};

const currentWaveIndex = computed(() => {
  return waves.value.findIndex((w) => w.status === 'active');
});

const activeWaveLabel = computed(() => {
  const activeWave = waves.value.find((w) => w.status === 'active');
  return activeWave ? `Onda ${activeWave.waveNumber}` : 'Nenhuma';
});

const nextPlannedWaveLabel = computed(() => {
  const nextWave = waves.value.find((w) => w.status === 'planned');
  return nextWave ? `Onda ${nextWave.waveNumber}` : 'Sem próxima';
});

const progressiveWaveIndex = computed(() => {
  return currentWaveIndex.value >= 0 ? currentWaveIndex.value : 0;
});

const isFutureWave = (index: number, status: ProjectWave['status']) => {
  return status === 'planned' && index > progressiveWaveIndex.value;
};

const isSelectedWaveFuture = computed(() => {
  if (!selectedWave.value) return false;
  const index = waves.value.findIndex((w) => w._id === selectedWave.value?._id);
  if (index < 0) return false;
  return isFutureWave(index, selectedWave.value.status);
});

const selectedWaveTasks = computed(() => {
  if (!selectedWave.value) return [];
  const ids = new Set((selectedWave.value.taskIds || []).map((id) => String(id)));
  return projectTasks.value.filter((task) => ids.has(String(task._id)));
});

const estimateTaskHours = (task: ProjectTask) => {
  if (typeof task.pertExpectedMinutes === 'number' && task.pertExpectedMinutes > 0) {
    return task.pertExpectedMinutes / 60;
  }
  if (typeof task.pomodorosPlanned === 'number' && task.pomodorosPlanned > 0) {
    return task.pomodorosPlanned * 0.5;
  }
  return 1;
};

const getWaveIcon = (status: string) => {
  const map: Record<string, string> = {
    planned: 'mdi-clock-outline',
    active: 'mdi-play-circle',
    completed: 'mdi-check-circle',
  };
  return map[status] || 'mdi-wave';
};

const getWaveStatusLabel = (status: ProjectWave['status']) => {
  const map: Record<ProjectWave['status'], string> = {
    planned: 'Planejada',
    active: 'Ativa',
    completed: 'Concluída',
  };
  return map[status];
};

const getWaveCompactLabel = (wave: ProjectWave, index: number) => {
  if (wave.status === 'active') {
    return 'Em execução';
  }
  if (wave.status === 'completed') {
    return 'Já concluída';
  }
  if (isFutureWave(index, wave.status)) {
    return 'Próxima etapa';
  }
  return 'Planejamento';
};

const getGranularityDescription = (waveNumber: number) => {
  if (waveNumber <= 2) {
    return 'Todas as sub-tarefas e passos detalhados';
  } else if (waveNumber <= 4) {
    return 'Marcos principais e tarefas críticas';
  } else {
    return 'Apenas milestones de alto nível';
  }
};

const formatDate = (date: string) => {
  return new Date(date).toLocaleDateString('pt-BR', {
    month: 'short',
    day: 'numeric',
  });
};

const selectWave = (wave: ProjectWave) => {
  selectedWave.value = wave;
  showWaveDialog.value = true;
};

const refreshProjectData = async (providedWaves?: ProjectWave[]) => {
  const selectedWaveId = selectedWave.value?._id ?? null;
  const nextWaves =
    providedWaves ?? (await apiRequest<ProjectWave[]>(`/projects/${props.projectId}/waves`));

  waves.value = nextWaves || [];
  projectTasks.value = await apiRequest<ProjectTask[]>(`/projects/${props.projectId}/tasks`);

  if (waves.value.length === 0) {
    selectedWave.value = null;
    showWaveDialog.value = false;
    return;
  }

  selectedWave.value =
    (selectedWaveId ? (waves.value.find((wave) => wave._id === selectedWaveId) ?? null) : null) ||
    waves.value[progressiveWaveIndex.value] ||
    waves.value[0] ||
    null;
};

const generateWaves = async () => {
  if (props.planDisabledReason) {
    notify(props.planDisabledReason);
    return;
  }
  if (waves.value.length > 0) {
    const ok = await askConfirm({
      title: 'Replanejar as ondas?',
      message:
        'Ondas em andamento, concluídas ou já detalhadas são mantidas; só o trabalho ainda não detalhado é redistribuído.',
      confirmText: 'Replanejar',
    });
    if (!ok) return;
  }
  loading.value = true;
  try {
    if (props.beforePlan && !(await props.beforePlan())) return;
    const response = await apiRequest<ProjectWave[]>(`/projects/${props.projectId}/generate-waves`, {
      method: 'POST',
      body: {
        waveLengthDays: 28, // 4 semanas - duração é calculada do projeto.deadline
      },
    });
    await refreshProjectData(response);
  } catch (error) {
    console.error('Erro ao gerar ondas:', error);
    notify(`Erro ao planejar ondas: ${apiErrorMessage(error)}`, 'error');
  } finally {
    loading.value = false;
  }
};

const activateWave = async (waveId: string) => {
  try {
    await apiRequest<void>(`/projects/${props.projectId}/waves/${waveId}`, {
      method: 'PATCH',
      body: { status: 'active' },
    });
    await refreshProjectData();
  } catch (error) {
    console.error('Erro ao ativar onda:', error);
    notify('Não foi possível ativar a onda.', 'error');
  }
};

const completeWave = async (waveId: string) => {
  try {
    await apiRequest<void>(`/projects/${props.projectId}/waves/${waveId}`, {
      method: 'PATCH',
      body: { status: 'completed' },
    });
    await refreshProjectData();
  } catch (error) {
    console.error('Erro ao completar onda:', error);
    notify('Não foi possível marcar a onda como concluída.', 'error');
  }
};

const replanTaskDeadlines = async () => {
  replanningDeadlines.value = true;
  try {
    const response = await apiRequest<ReplanTaskDeadlinesResponse>(
      `/projects/${props.projectId}/waves/replan-task-deadlines`,
      {
        method: 'POST',
      },
    );

    await refreshProjectData();
    console.debug(
      `[waves] replanejamento concluído: ${response.updatedCount} tarefas atualizadas em ${response.waveCount} ondas`,
    );
  } catch (error) {
    console.error('Erro ao replanejar prazos das tarefas:', error);
    notify('Não foi possível replanejar os prazos das missões.', 'error');
  } finally {
    replanningDeadlines.value = false;
  }
};

onMounted(async () => {
  try {
    await refreshProjectData();
  } catch (error) {
    // Erro ao carregar ondas é esperado se a rota não existir ainda
    console.debug('Ondas não existem ainda:', error);
  }
});
</script>

<style scoped src="./ProjectWavesTimeline.css"></style>
