<template>
  <!-- Mapa de Dependências: ocupa as duas folhas (o mapa cresce para a direita, coluna a coluna) -->
  <v-sheet class="page-container depmap-spread" elevation="0" color="transparent" @click.stop>
    <v-sheet class="page depmap-page" elevation="0" color="transparent" @click.stop>
      <header class="depmap-header">
        <h3 class="page-title">🗺️ Mapa de Dependências</h3>
        <div v-if="overview && overview.waves.length" class="depmap-controls">
          <div class="wave-tabs" role="tablist" aria-label="Onda">
            <button
              v-for="wave in overview.waves"
              :key="String(wave.waveNumber)"
              type="button"
              role="tab"
              class="wave-tab"
              :class="{ 'is-active': wave.waveNumber === selectedWave }"
              :aria-selected="wave.waveNumber === selectedWave"
              @click="selectWave(wave.waveNumber)"
            >
              {{ wave.label }}<span v-if="wave.isCurrent" class="wave-tab-tag">atual</span>
            </button>
          </div>
          <button
            type="button"
            class="wave-tab done-toggle"
            :class="{ 'is-active': showDone }"
            :aria-pressed="showDone"
            @click="showDone = !showDone"
          >
            <v-icon size="15">{{ showDone ? 'mdi-eye' : 'mdi-eye-off-outline' }}</v-icon>
            Concluídas
          </button>
        </div>
      </header>

      <div v-if="loading" class="depmap-loading">
        <v-progress-circular indeterminate color="#8a5a2b" />
      </div>

      <p v-else-if="error" class="depmap-empty">{{ error }}</p>

      <p v-else-if="!overview || overview.waves.length === 0" class="depmap-empty">
        Ainda não há micro-tarefas. Detalhe uma onda em <strong>EAP (WBS) &amp; Ondas</strong> para
        montar o mapa.
      </p>

      <template v-else-if="current">
        <!-- Resumo em uma faixa: o mapa é o protagonista -->
        <dl v-if="isPhone" class="book-plate">
          <div>
            <dt>liberadas agora</dt>
            <dd>{{ current.map.totals.readyCount }}</dd>
          </div>
          <div>
            <dt>abertas</dt>
            <dd>{{ current.map.totals.tasks - current.map.totals.doneTasks }}</dd>
          </div>
          <div>
            <dt>horas abertas</dt>
            <dd>{{ formatHours(current.map.totals.openHours) }}</dd>
          </div>
        </dl>
        <div class="depmap-summary">
          <div v-if="!isPhone" class="stat">
            <span class="stat-icon">✅</span>
            <div class="stat-body">
              <strong>{{
                plural(current.map.totals.readyCount, 'liberada agora', 'liberadas agora')
              }}</strong>
              <small>
                {{
                  plural(
                    current.map.totals.tasks - current.map.totals.doneTasks,
                    'tarefa aberta',
                    'tarefas abertas',
                  )
                }}
                · {{ formatHours(current.map.totals.openHours) }}
              </small>
            </div>
          </div>
          <div class="stat">
            <span class="stat-icon"><BookGlyph text="🔑" /></span>
            <div class="stat-body">
              <template v-if="topBottleneck">
                <button
                  type="button"
                  class="link-btn stat-line"
                  :title="topBottleneck.name"
                  @click="select(topBottleneck.id)"
                >
                  {{ topBottleneck.name }}
                </button>
                <small>
                  gargalo · libera {{ formatHours(topBottleneck.unlocksHours) }}
                  <template v-if="current.map.bottlenecks.length > 1">
                    · +{{ current.map.bottlenecks.length - 1 }} com 🔑
                  </template>
                </small>
              </template>
              <template v-else>
                <strong>Sem gargalos</strong>
                <small>nenhuma tarefa trava as outras</small>
              </template>
            </div>
          </div>
          <div class="stat">
            <span class="stat-icon"><BookGlyph text="⛓️" /></span>
            <div class="stat-body">
              <template v-if="current.map.longestChain.taskIds.length">
                <strong>Sequência mais longa: {{ formatHours(current.map.longestChain.hours) }}</strong>
                <small>
                  {{ plural(current.map.longestChain.taskIds.length, 'tarefa', 'tarefas') }} em fila:
                  comece cedo por ela
                </small>
              </template>
              <template v-else>
                <strong>Nada encadeado</strong>
                <small>nenhuma tarefa aberta depende de outra</small>
              </template>
            </div>
          </div>
        </div>

        <!-- O mapa -->
        <div v-if="!isPhone" class="depmap-legend">
          <span class="legend-item"><i class="legend-swatch is-ready" />liberada</span>
          <span class="legend-item"><i class="legend-swatch is-blocked" />esperando</span>
          <span v-if="showDone" class="legend-item"><i class="legend-swatch is-done" />concluída</span>
          <span class="legend-item"><i class="legend-line is-chain" />sequência mais longa</span>
          <span class="legend-hint">Clique numa tarefa para ver o caminho dela.</span>
        </div>

        <!-- No celular o mapa não cabe: as colunas viram passos, um embaixo do outro -->
        <ol v-if="isPhone" class="depmap-steps">
          <li v-for="step in steps" :key="step.column">
            <h4 class="step-title">{{ step.title }}</h4>
            <button
              v-for="node in step.nodes"
              :key="node.id"
              type="button"
              class="task-card"
              :class="[
                `is-${node.status}`,
                {
                  'is-chain': node.onLongestChain,
                  'is-selected': node.id === selectedId,
                  'is-dim': highlight && !highlight.has(node.id),
                },
              ]"
              :data-id="node.id"
              @click="select(node.id)"
            >
              <span class="task-name">{{ node.name }}</span>
              <span class="task-meta">
                <v-icon v-if="node.status === 'done'" size="13">mdi-check</v-icon>
                <v-icon v-else-if="node.status === 'blocked'" size="13">mdi-lock-outline</v-icon>
                {{ formatHours(node.hours) }}
                <span v-if="node.packageName" class="task-package">· {{ node.packageName }}</span>
                <span v-if="bottleneckIds.has(node.id)" class="task-key" title="Gargalo">🔑</span>
              </span>
              <span v-if="waitingNames(node).length" class="task-waits">
                Espera: {{ waitingNames(node).join(', ') }}
              </span>
            </button>
          </li>
        </ol>

        <div v-else class="depmap-stage">
          <div ref="board" class="depmap-board" @click.self="selectedId = null">
            <div
              class="depmap-canvas"
              :style="{ width: `${layout.width}px`, height: `${layout.height}px` }"
              @click.self="selectedId = null"
            >
              <svg class="depmap-edges" :width="layout.width" :height="layout.height" aria-hidden="true">
                <defs>
                  <marker
                    id="depmap-arrow"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerUnits="userSpaceOnUse"
                    markerWidth="10"
                    markerHeight="10"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="#8a6a4a" />
                  </marker>
                  <marker
                    id="depmap-arrow-chain"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerUnits="userSpaceOnUse"
                    markerWidth="10"
                    markerHeight="10"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="#b8860b" />
                  </marker>
                </defs>
                <path
                  v-for="edge in layout.edges"
                  :key="`${edge.from}>${edge.to}`"
                  :d="edge.d"
                  class="depmap-edge"
                  :class="{
                    'is-chain': edge.onLongestChain,
                    'is-dim': highlight && !(highlight.has(edge.from) && highlight.has(edge.to)),
                  }"
                  :marker-end="edge.onLongestChain ? 'url(#depmap-arrow-chain)' : 'url(#depmap-arrow)'"
                />
              </svg>

              <button
                v-for="node in layout.nodes"
                :key="node.id"
                type="button"
                class="task-card"
                :class="[
                  `is-${node.status}`,
                  {
                    'is-chain': node.onLongestChain,
                    'is-selected': node.id === selectedId,
                    'is-dim': highlight && !highlight.has(node.id),
                  },
                ]"
                :style="{
                  left: `${node.x}px`,
                  top: `${node.y}px`,
                  width: `${CARD_WIDTH}px`,
                  height: `${CARD_HEIGHT}px`,
                }"
                :title="node.name"
                :data-id="node.id"
                @click="select(node.id)"
              >
                <span class="task-name">{{ node.name }}</span>
                <span class="task-meta">
                  <v-icon v-if="node.status === 'done'" size="13">mdi-check</v-icon>
                  <v-icon v-else-if="node.status === 'blocked'" size="13">mdi-lock-outline</v-icon>
                  {{ formatHours(node.hours) }}
                  <span v-if="node.packageName" class="task-package">· {{ node.packageName }}</span>
                  <span v-if="bottleneckIds.has(node.id)" class="task-key" title="Gargalo">🔑</span>
                </span>
              </button>
            </div>
          </div>

          <!-- Detalhe da tarefa clicada: flutua sobre o canto do mapa, sem empurrá-lo -->
          <section v-if="selected" class="depmap-detail" :class="detailCorner">
            <div class="detail-head">
              <div>
                <div class="detail-name">{{ selected.name }}</div>
                <div class="detail-sub">
                  {{ statusLabel(selected.status) }} · {{ formatHours(selected.hours) }}
                  <span v-if="selected.packageName"> · {{ selected.packageName }}</span>
                </div>
              </div>
              <v-btn
                icon="mdi-close"
                size="small"
                variant="text"
                aria-label="Fechar"
                @click="selectedId = null"
              />
            </div>
            <ul class="detail-list">
              <li v-if="waitingFor.length"><strong>Espera:</strong> {{ waitingFor.join(', ') }}</li>
              <li v-else-if="selected.status === 'ready'">Pode começar agora.</li>
              <li>{{ unlocksText(selected) }}</li>
              <li v-if="selected.onLongestChain">Faz parte da sequência mais longa da onda.</li>
            </ul>
          </section>
        </div>

        <p v-if="current.map.edges.length === 0" class="depmap-note">
          Nenhuma tarefa desta onda depende de outra: todas podem ser feitas em qualquer ordem.
        </p>
        <p v-if="current.map.cycleEdges > 0" class="depmap-note">
          {{ plural(current.map.cycleEdges, 'dependência forma', 'dependências formam') }} um ciclo (A
          espera B, que espera A) e foi ignorada no cálculo. Revise essas tarefas no mural.
        </p>
      </template>
    </v-sheet>
  </v-sheet>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useApi } from '~/composables/api';
import BookGlyph from '~/features/projects/components/BookGlyph.vue';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  formatHours,
  layoutDependencyMap,
  plural,
  relatedIds,
  statusLabel,
  unlocksText,
  visibleNodes,
  type DependencyMapOverview,
  type MapNode,
} from '~/features/projects/composables/useDependencyMap';
import type { Project } from '~/models/Project';

const props = defineProps<{
  project: Partial<Project> | null;
  editing?: boolean;
}>();

const { isPhone } = usePhoneLayout();
const loading = ref(false);
const error = ref('');
const overview = ref<DependencyMapOverview | null>(null);
const selectedWave = ref<number | null>(null);
const showDone = ref(false);
const selectedId = ref<string | null>(null);
const board = ref<HTMLElement | null>(null);
/** canto do painel de detalhe: o oposto ao cartão clicado, para não cobri-lo */
const detailCorner = ref<string[]>(['at-bottom', 'at-right']);

const projectId = computed(() => {
  const p = props.project;
  return String(p?._id ?? p?.id ?? '');
});

const current = computed(
  () =>
    overview.value?.waves.find((w) => w.waveNumber === selectedWave.value) ??
    overview.value?.waves[0] ??
    null,
);

const layout = computed(() => {
  const map = current.value?.map;
  if (!map) return layoutDependencyMap([], []);
  return layoutDependencyMap(visibleNodes(map, showDone.value), map.edges);
});

const topBottleneck = computed(() => current.value?.map.bottlenecks[0] ?? null);
const bottleneckIds = computed(() => new Set(current.value?.map.bottlenecks.map((b) => b.id) ?? []));
const selected = computed(() => current.value?.map.nodes.find((n) => n.id === selectedId.value) ?? null);
const highlight = computed(() =>
  selectedId.value && current.value ? relatedIds(selectedId.value, current.value.map.edges) : null,
);

/** Predecessoras ainda abertas (da onda e de fora dela) */
function waitingNames(node: MapNode): string[] {
  const map = current.value?.map;
  if (!map || node.status === 'done') return [];
  const byId = new Map(map.nodes.map((n) => [n.id, n]));
  const inside = map.edges
    .filter((e) => e.to === node.id && byId.get(e.from)?.status !== 'done')
    .map((e) => byId.get(e.from)?.name ?? 'Tarefa');
  const outside = node.externalBlockers.map((b) => `${b.name} (outra onda)`);
  return [...inside, ...outside];
}

const waitingFor = computed(() => (selected.value ? waitingNames(selected.value) : []));

const steps = computed(() => {
  const columns = [...new Set(layout.value.nodes.map((n) => n.column))].sort((a, b) => a - b);
  return columns.map((column, i) => ({
    column,
    title: i === 0 ? 'Primeiro' : `Depois · passo ${i + 1}`,
    nodes: layout.value.nodes.filter((n) => n.column === column),
  }));
});

async function select(id: string) {
  selectedId.value = selectedId.value === id ? null : id;
  // Uma tarefa concluída escondida: mostra as concluídas para ela aparecer no mapa
  if (selected.value?.status === 'done') showDone.value = true;
  if (!selectedId.value) return;
  await nextTick();
  const card = board.value?.querySelector<HTMLElement>(`[data-id="${selectedId.value}"]`);
  if (!card || !board.value) return;
  card.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  const b = board.value.getBoundingClientRect();
  const c = card.getBoundingClientRect();
  detailCorner.value = [
    c.top + c.height / 2 > b.top + b.height / 2 ? 'at-top' : 'at-bottom',
    c.left + c.width / 2 > b.left + b.width / 2 ? 'at-left' : 'at-right',
  ];
}

function selectWave(waveNumber: number | null) {
  selectedWave.value = waveNumber;
  selectedId.value = null;
}

async function load() {
  if (!projectId.value) return;
  loading.value = true;
  error.value = '';
  try {
    const { get } = useApi(`/projects/${projectId.value}/dependency-map`);
    const { data, error: err } = await get();
    if (err || !data) {
      error.value = 'Não foi possível montar o mapa de dependências agora.';
      return;
    }
    overview.value = data as DependencyMapOverview;
    selectedWave.value = overview.value.defaultWave;
    selectedId.value = null;
  } finally {
    loading.value = false;
  }
}

onMounted(load);
watch(projectId, load);
</script>

<style scoped src="./DependencyMapPage.css"></style>
