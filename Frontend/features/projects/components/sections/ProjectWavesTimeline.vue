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
                    <p v-if="!isWaveCompact(entry.wave)" class="wave-subtitle">
                      {{ formatDate(entry.wave.startDate) }} - {{ formatDate(entry.wave.endDate) }}
                    </p>
                  </div>

                  <div v-if="!isWaveCompact(entry.wave)" class="wave-footer">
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
import { ref, computed, onMounted } from 'vue';
import type { Ref } from 'vue';
import InteractiveConversionDialog from '~/features/projects/components/dialogs/InteractiveConversionDialog.vue';
import { notify } from '~/composables/ui/useNotice';
import { askConfirm } from '~/composables/ui/useConfirm';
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
    providedWaves ?? (await $fetch<ProjectWave[]>(`/api/projects/${props.projectId}/waves`));

  waves.value = nextWaves || [];
  projectTasks.value = await $fetch<ProjectTask[]>(`/api/projects/${props.projectId}/tasks`);

  if (waves.value.length === 0) {
    selectedWave.value = null;
    showWaveDialog.value = false;
    return;
  }

  selectedWave.value =
    (selectedWaveId ? (waves.value.find((wave) => wave._id === selectedWaveId) ?? null) : null) ||
    waves.value[progressiveWaveIndex.value] ||
    waves.value[0];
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
    const response = await $fetch<ProjectWave[]>(`/api/projects/${props.projectId}/generate-waves`, {
      method: 'POST',
      body: {
        waveLengthDays: 28, // 4 semanas - duração é calculada do projeto.deadline
      },
    });
    await refreshProjectData(response);
  } catch (error: any) {
    console.error('Erro ao gerar ondas:', error);
    notify(`Erro ao planejar ondas: ${error?.data?.message || error?.message || error}`, 'error');
  } finally {
    loading.value = false;
  }
};

const activateWave = async (waveId: string) => {
  try {
    await $fetch<void>(`/api/projects/${props.projectId}/waves/${waveId}`, {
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
    await $fetch<void>(`/api/projects/${props.projectId}/waves/${waveId}`, {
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
    const response = await $fetch<ReplanTaskDeadlinesResponse>(
      `/api/projects/${props.projectId}/waves/replan-task-deadlines`,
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

<style scoped>
.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  margin-bottom: 0.85rem;
  flex-wrap: wrap;
}

.header-actions {
  display: flex;
  gap: 0.5rem;
  flex-wrap: nowrap;
}

.header-actions :deep(.v-btn) {
  flex: 1 1 0;
  min-width: 0;
}

.section-eyebrow {
  margin: 0;
  font-size: 0.68rem;
  line-height: 1;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #64748b;
}

.section-title {
  font-size: 1rem;
  font-weight: 700;
  margin: 0;
}

.header-meta {
  display: flex;
  gap: 0.7rem;
  flex-wrap: wrap;
  margin-top: 0.3rem;
  font-size: 0.72rem;
  color: #64748b;
}

.timeline-shell {
  border: 1px solid rgba(148, 163, 184, 0.22);
  border-radius: 16px;
  padding: 0.7rem 0.8rem 0.8rem;
  background:
    radial-gradient(circle at top left, rgba(59, 130, 246, 0.1), transparent 38%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(248, 250, 252, 0.96));
}

.timeline {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.12rem;
  width: 100%;
}

.timeline-row {
  --wave-column-gap: 0.55rem;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  column-gap: var(--wave-column-gap);
}

.timeline-row--compact {
  --wave-column-gap: 0.3rem;
  grid-template-columns: repeat(5, minmax(0, 1fr));
}

/* linhas de uma faixa aberta: recuadas sob a faixa, com um fio à esquerda */
.timeline-row--in-band {
  margin-left: 0.6rem;
  padding-left: 0.4rem;
  border-left: 2px solid rgba(59, 130, 246, 0.25);
}

/* ---------- Faixa de trimestre (ondas distantes recolhidas) ---------- */
.wave-band {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.45rem;
  width: 100%;
  margin: 0.15rem 0;
  padding: 0.3rem 0.55rem;
  overflow: hidden;
  border: 1px solid rgba(59, 130, 246, 0.18);
  border-radius: 10px;
  background: rgba(239, 246, 255, 0.7);
  color: #1e3a8a;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    background 0.15s ease,
    border-color 0.15s ease;
}

.wave-band:hover,
.wave-band:focus-visible {
  background: rgba(219, 234, 254, 0.9);
  border-color: rgba(59, 130, 246, 0.4);
}

.wave-band:focus-visible {
  outline: 2px solid #3b82f6;
  outline-offset: 1px;
}

.wave-band-chevron {
  flex: none;
  transition: transform 0.15s ease;
}

.wave-band--open .wave-band-chevron {
  transform: rotate(90deg);
}

.wave-band-title {
  flex: none;
  font-weight: 700;
  font-size: 0.74rem;
  white-space: nowrap;
}

.wave-band-subtitle {
  position: relative;
  z-index: 1;
  min-width: 0;
  overflow: hidden;
  font-size: 0.7rem;
  color: #475569;
  white-space: nowrap;
  text-overflow: ellipsis;
}

/* mar de ondinhas ao fundo, à direita: lembra a série de ondas recolhida */
.wave-band-sea {
  flex: 1 1 auto;
  align-self: stretch;
  min-width: 2rem;
  opacity: 0.55;
  background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='12' viewBox='0 0 28 12'%3E%3Cpath d='M0 9 C5 9 7 3 12 3 C16 3 17 7 15.5 8 C14.5 8.6 13.8 7.4 14.6 7 M15.5 8 C19 10 23 9 28 9' fill='none' stroke='%233b82f6' stroke-width='1.2' stroke-linecap='round'/%3E%3C/svg%3E")
    right center / 28px 12px repeat-x;
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 40%);
  mask-image: linear-gradient(90deg, transparent, #000 40%);
}

.wave-item {
  cursor: pointer;
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease,
    border-color 0.2s ease;
  min-width: 0;
}

.wave-surface {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.28rem;
  height: 100%;
  padding: 0.35rem 0.25rem 0.2rem;
  border-radius: 12px;
}

.wave-item:hover {
  transform: translateY(-2px);
}

.wave-item.wave-status-planned {
  color: #1976d2;
}

.wave-item.wave-status-active {
  color: #2e7d32;
}

.wave-item.wave-status-completed {
  color: #1565c0;
}

.wave-item.wave-current {
  transform: translateY(-1px);
}

.wave-item.wave-future {
  opacity: 0.8;
  filter: saturate(0.82);
}

.wave-item.wave-compact {
  opacity: 0.6;
  filter: saturate(0.65);
}

.wave-item.wave-no-tasks:not(.wave-current) {
  opacity: 0.68;
  filter: saturate(0.65);
}

.wave-item.wave-compact.wave-no-tasks {
  opacity: 0.45;
  filter: saturate(0.5);
}

.wave-marker-wrap {
  position: relative;
  width: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 26px;
}

.wave-connector {
  position: absolute;
  inset: 50% -0.55rem auto;
  height: 2px;
  transform: translateY(-50%);
  background: linear-gradient(
    90deg,
    rgba(148, 163, 184, 0.24),
    rgba(148, 163, 184, 0.52),
    rgba(148, 163, 184, 0.24)
  );
}

.wave-connector-wave {
  position: absolute;
  z-index: 0;
  top: 50%;
  left: 50%;
  width: calc(100% + var(--wave-column-gap));
  height: 24px;
  overflow: visible;
  transform: translateY(-50%);
  pointer-events: none;
}

.wave-connector-wave path {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* água sob a onda: azul translúcido que some para baixo (sem gradiente com id, que quebra com SVGs repetidos) */
.wave-connector-wave .wave-water {
  fill: rgba(96, 165, 250, 0.2);
  stroke: none;
}

/* interior do tubo, mais escuro: dá profundidade ao caracol */
.wave-connector-wave .wave-barrel {
  fill: rgba(37, 99, 235, 0.22);
  stroke: none;
}

.wave-connector-wave .wave-outline {
  stroke: #2563eb;
  stroke-width: 1.9;
}

/* linhas de fluxo dentro do tubo e nas costas da onda */
.wave-connector-wave .wave-flow {
  stroke: rgba(37, 99, 235, 0.55);
  stroke-width: 0.8;
}

.wave-connector-wave .wave-surface-line {
  stroke: rgba(37, 99, 235, 0.7);
  stroke-width: 1.2;
}

/* espuma na crista e respingos na frente do lábio */
.wave-connector-wave .wave-foam {
  stroke: rgba(255, 255, 255, 0.95);
  stroke-width: 1.1;
}

.wave-connector-wave .wave-spray {
  stroke: rgba(59, 130, 246, 0.8);
  stroke-width: 1.4;
}

/* ondas alternadas menores, como uma série chegando à praia (nunca de cabeça para baixo) */
.timeline-row--compact .wave-item:nth-child(even) .wave-connector-wave {
  transform: translateY(-50%) scaleY(0.78);
  transform-origin: 50% 75%;
}

.timeline-row .wave-item:last-child .wave-connector-wave {
  display: none;
}

.wave-item:first-child .wave-connector {
  left: 50%;
}

.wave-item:last-child .wave-connector {
  right: 50%;
}

.wave-marker {
  display: flex;
  justify-content: center;
  align-items: center;
  position: relative;
  z-index: 1;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #eff6ff;
  border: 2px solid currentColor;
  color: #1976d2;
}

.wave-status-active .wave-marker {
  background: #ecfdf3;
  color: #388e3c;
}

.wave-status-completed .wave-marker {
  background: #eff6ff;
  color: #1565c0;
}

.wave-item.wave-has-tasks .wave-marker {
  background: #1976d2;
  color: #fff;
}

.wave-item.wave-no-tasks .wave-marker {
  background: #f1f5f9;
}

.wave-item.wave-compact .wave-surface {
  gap: 0.22rem;
  padding: 0.2rem 0.15rem 0.1rem;
}

.wave-item.wave-compact .wave-marker-wrap {
  min-height: 21px;
}

.wave-item.wave-compact .wave-marker {
  width: 22px;
  height: 22px;
}

.wave-label {
  min-width: 0;
  text-align: center;
}

.wave-title {
  font-weight: 600;
  font-size: 0.7rem;
  line-height: 1.1;
  margin: 0 0 0.08rem;
  color: #0f172a;
}

.wave-item.wave-compact .wave-title {
  font-size: 0.62rem;
}

.wave-subtitle {
  font-size: 0.56rem;
  color: #64748b;
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wave-footer {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  margin-top: 0.08rem;
  flex-wrap: wrap;
}

.wave-tasks-count {
  font-size: 0.56rem;
  color: #475569;
  background: rgba(15, 23, 42, 0.05);
  padding: 0.16rem 0.38rem;
  border-radius: 999px;
}

.wave-item.wave-compact .wave-tasks-count {
  font-size: 0.56rem;
  padding: 0.12rem 0.28rem;
}

.wave-status-chip {
  max-width: 84px;
}

.wave-tooltip {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.tooltip-title {
  font-weight: 700;
  color: #e2e8f0;
}

.tooltip-line {
  font-size: 0.8rem;
  color: #cbd5e1;
}

.tooltip-description {
  margin-top: 0.3rem;
  font-size: 0.8rem;
  color: #f8fafc;
}

.timeline-legend {
  display: flex;
  gap: 0.9rem;
  flex-wrap: wrap;
  margin-top: 0.45rem;
  padding-inline: 0.1rem;
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.74rem;
  color: #64748b;
}

.legend-dot {
  width: 10px;
  height: 10px;
  border-radius: 999px;
  box-sizing: border-box;
}

.legend-dot.planned {
  background: #64b5f6;
}

.legend-dot.active {
  background: #4caf50;
}

.legend-dot.completed {
  background: #90caf9;
}

.legend-dot.has-tasks {
  background: #1976d2;
  border: 1px solid #1976d2;
}

.legend-dot.no-tasks {
  background: #f1f5f9;
  border: 1px solid #64748b;
}

.granularity-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem;
  background: rgba(33, 150, 243, 0.08);
  border-left: 3px solid #2196f3;
  border-radius: 4px;
  font-size: 0.85rem;
}

.status-planned {
  background-color: rgba(100, 181, 246, 0.2) !important;
  color: #1976d2 !important;
}

.status-active {
  background-color: rgba(76, 175, 80, 0.2) !important;
  color: #388e3c !important;
}

.status-completed {
  background-color: rgba(144, 202, 249, 0.2) !important;
  color: #1565c0 !important;
}

.v-card.wave-dialog-card {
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

.wave-card-header {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.6rem 0.6rem 0.6rem 0.9rem;
  background: linear-gradient(180deg, hsl(24, 38%, 26%) 0%, hsl(20, 42%, 15%) 100%);
  border-bottom: 3px solid hsl(38, 60%, 42%);
}

.wave-card-seal {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  flex: none;
  border-radius: 50%;
  font-size: 1rem;
  background:
    radial-gradient(circle at 35% 30%, rgba(255, 255, 255, 0.35), transparent 55%), var(--guild-wax-blue);
  box-shadow:
    inset 0 -2px 4px rgba(0, 0, 0, 0.4),
    0 2px 4px rgba(0, 0, 0, 0.5);
}

.wave-card-title {
  margin: 0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.25rem;
  font-weight: 400;
  color: hsl(40, 75%, 88%);
  text-shadow: 0 2px 3px rgba(0, 0, 0, 0.7);
}

/* status como fita de cera */
.wave-card-status {
  padding: 0.1rem 0.6rem;
  border-radius: 999px;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.75rem;
  color: hsl(40, 80%, 94%);
  background: var(--guild-wax-blue);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25);
}

.wave-card-status.is-active {
  background: var(--guild-wax-green);
}

.wave-card-status.is-completed {
  background: var(--guild-wax-gold);
  color: hsl(30, 60%, 12%);
}

.wave-card-close {
  color: hsl(38, 45%, 80%) !important;
}

.wave-card-body {
  padding: 1rem 1.1rem 0.5rem !important;
}

.wave-card-facts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
  margin-bottom: 0.85rem;
}

.wave-card-facts > div {
  display: flex;
  flex-direction: column;
}

.fact-label {
  font-size: 0.68rem;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: hsl(25, 25%, 42%);
}

.fact-value {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.05rem;
}

.wave-card-focus {
  margin-bottom: 0.9rem;
  padding: 0.55rem 0.75rem;
  border: 1px dashed rgba(110, 70, 30, 0.45);
  border-left: 4px solid var(--guild-wax-gold);
  border-radius: 4px;
  background: rgba(255, 252, 240, 0.65);
}

.wave-card-focus p {
  margin: 0.15rem 0 0;
  font-size: 0.88rem;
}

.wave-card-section {
  margin-bottom: 0.8rem;
}

.wave-card-section-title {
  margin: 0 0 0.4rem;
  padding-bottom: 0.25rem;
  border-bottom: 1px solid rgba(110, 70, 30, 0.3);
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.95rem;
  font-weight: 400;
}

.wave-card-slices {
  max-height: 260px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.slice-item,
.wave-task-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.45rem 0.2rem;
}

.slice-item + .slice-item,
.wave-task-row + .wave-task-row {
  border-top: 1px dashed rgba(110, 70, 30, 0.25);
}

.slice-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.slice-name {
  font-weight: 600;
  font-size: 0.88rem;
}

.slice-goal {
  font-size: 0.78rem;
  color: hsl(25, 25%, 38%);
}

.slice-hours {
  flex: none;
  padding: 0.05rem 0.45rem;
  border: 1px solid rgba(110, 70, 30, 0.4);
  border-radius: 999px;
  font-size: 0.72rem;
}

.slice-status {
  flex: none;
  padding: 0.05rem 0.5rem;
  border-radius: 999px;
  font-size: 0.72rem;
  background: rgba(110, 70, 30, 0.12);
}

.slice-status.is-detailed {
  color: hsl(140, 70%, 95%);
  background: var(--guild-wax-green);
}

.wave-card-empty {
  margin: 0;
  font-size: 0.8rem;
  color: hsl(25, 25%, 42%);
}

/* motivo do bloqueio: bilhete com cadeado */
.wave-card-lock {
  display: flex;
  align-items: flex-start;
  gap: 0.4rem;
  margin: 0.25rem 0 0.5rem;
  padding: 0.5rem 0.7rem;
  border-left: 4px solid var(--guild-iron-light);
  border-radius: 4px;
  background: rgba(60, 50, 40, 0.08);
  font-size: 0.8rem;
}

.wave-card-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding: 0.7rem 1rem;
  background: linear-gradient(180deg, hsl(36, 45%, 78%) 0%, hsl(32, 40%, 70%) 100%);
  border-top: 2px solid hsl(28, 35%, 40%);
}

@media (max-width: 700px) {
  .header-actions {
    gap: 0.35rem;
  }

  .header-actions :deep(.v-btn) {
    padding-inline: 0.5rem;
    font-size: 0.75rem;
  }

  .timeline-shell {
    padding: 0.65rem 0.7rem 0.75rem;
  }

  .header-meta {
    gap: 0.45rem;
    font-size: 0.68rem;
  }
}
</style>
