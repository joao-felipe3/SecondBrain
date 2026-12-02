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
        <div class="depmap-summary">
          <div class="stat">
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
            <span class="stat-icon">🔑</span>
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
            <span class="stat-icon">⛓️</span>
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
        <div class="depmap-legend">
          <span class="legend-item"><i class="legend-swatch is-ready" />liberada</span>
          <span class="legend-item"><i class="legend-swatch is-blocked" />esperando</span>
          <span v-if="showDone" class="legend-item"><i class="legend-swatch is-done" />concluída</span>
          <span class="legend-item"><i class="legend-line is-chain" />sequência mais longa</span>
          <span class="legend-hint">Clique numa tarefa para ver o caminho dela.</span>
        </div>

        <div class="depmap-stage">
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
} from '~/features/projects/composables/useDependencyMap';
import type { Project } from '~/models/Project';

const props = defineProps<{
  project: Project | Record<string, any> | null;
  editing?: boolean;
}>();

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
  const p = props.project as Record<string, any> | null;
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
const waitingFor = computed(() => {
  const node = selected.value;
  const map = current.value?.map;
  if (!node || !map || node.status === 'done') return [];
  const byId = new Map(map.nodes.map((n) => [n.id, n]));
  const inside = map.edges
    .filter((e) => e.to === node.id && byId.get(e.from)?.status !== 'done')
    .map((e) => byId.get(e.from)?.name ?? 'Tarefa');
  const outside = node.externalBlockers.map((b) => `${b.name} (outra onda)`);
  return [...inside, ...outside];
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

<style scoped>
/* Duas folhas, conteúdo empilhado do topo (o .page global é uma grade que esticava o título) */
.depmap-spread {
  position: absolute;
  inset: 0;
  height: auto;
  min-height: 0;
  padding: 0.5rem;
}

.depmap-spread::before {
  display: none;
}

.page.depmap-page {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  min-height: 0;
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 0.6rem 0.8rem;
  text-align: left;
  background: rgba(255, 255, 255, 0.9);
  border-radius: 8px;
}

.page.depmap-page > * {
  flex-shrink: 0;
}

/* o livro justifica o texto das páginas; aqui abriria buracos entre as palavras */
.page.depmap-page :is(p, li, small, strong, span, div) {
  text-align: left;
}

.depmap-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}

.page-title {
  margin: 0 !important;
  font-size: 1.1rem;
}

.depmap-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}

.wave-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
}

.wave-tab {
  padding: 0.3rem 0.75rem;
  border: 1px solid rgba(110, 70, 30, 0.35);
  border-radius: 999px;
  background: rgba(255, 250, 238, 0.9);
  color: #5a3416;
  font-size: 0.85rem;
  cursor: pointer;
}

.wave-tab:hover {
  background: rgba(201, 149, 43, 0.15);
}

.wave-tab.is-active {
  border-color: #6b3e17;
  background: linear-gradient(180deg, #8a5a2b, #6b3e17);
  color: #fff8e6;
}

.done-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}

.wave-tab-tag {
  margin-left: 0.35rem;
  padding: 0 0.35rem;
  border-radius: 999px;
  font-size: 0.7rem;
  background: rgba(201, 149, 43, 0.35);
}

.depmap-loading {
  display: grid;
  place-items: center;
  padding: 3rem 0;
}

.depmap-empty {
  margin: 1rem 0 0;
  font-size: 0.95rem;
  color: #6b4f3a;
}

/* ---------- resumo ---------- */
.depmap-summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 0.5rem;
}

.stat {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  min-width: 0;
  padding: 0.45rem 0.7rem;
  border: 1px solid rgba(110, 70, 30, 0.25);
  border-radius: 8px;
  background: rgba(255, 252, 244, 0.9);
}

.stat-icon {
  flex: none;
  font-size: 1.25rem;
}

.stat-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.25;
}

.stat-body strong {
  font-size: 0.92rem;
  font-weight: 600;
  color: #3d2814;
}

.stat-body small {
  font-size: 0.78rem;
  color: #6b4f3a;
}

.stat-line {
  display: block;
  max-width: 100%;
  font-size: 0.92rem;
  font-weight: 600;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.link-btn {
  display: inline;
  padding: 0;
  font: inherit;
  border: 0;
  background: none;
  color: #20579a;
  text-align: left;
  cursor: pointer;
  text-decoration: underline dotted;
}

/* ---------- legenda ---------- */
.depmap-legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 1rem;
  font-size: 0.8rem;
  color: #6b4f3a;
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}

.legend-swatch {
  display: inline-block;
  width: 14px;
  height: 14px;
  border-radius: 3px;
  border-left: 4px solid;
  background: #fffaf0;
}

.legend-swatch.is-ready {
  border-color: var(--guild-wax-green, #1f8a4c);
}

.legend-swatch.is-blocked {
  border-color: #9a8a78;
}

.legend-swatch.is-done {
  border-color: #b9a88f;
  opacity: 0.6;
}

.legend-line {
  display: inline-block;
  width: 22px;
  height: 0;
  border-top: 3px solid #b8860b;
}

.legend-hint {
  margin-left: auto;
  font-style: italic;
}

/* ---------- mapa ---------- */
/* o mapa ocupa o que sobra da página e rola dentro dela */
.page.depmap-page > .depmap-stage {
  flex: 1 0 260px;
}

.depmap-stage {
  position: relative;
  display: flex;
  min-height: 260px;
}

.depmap-board {
  position: relative;
  flex: 1;
  min-width: 0;
  overflow: auto;
  border: 1px solid rgba(110, 70, 30, 0.22);
  border-radius: 8px;
  background:
    radial-gradient(circle at 20% 15%, rgba(201, 149, 43, 0.08), transparent 55%),
    repeating-linear-gradient(0deg, rgba(110, 70, 30, 0.035) 0 1px, transparent 1px 24px), #fbf5e6;
}

.depmap-canvas {
  position: relative;
}

.depmap-edges {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.depmap-edge {
  fill: none;
  stroke: #8a6a4a;
  stroke-width: 1.6;
  opacity: 0.75;
  transition: opacity 0.15s;
}

.depmap-edge.is-chain {
  stroke: #b8860b;
  stroke-width: 3;
  opacity: 0.95;
}

.depmap-edge.is-dim {
  opacity: 0.12;
}

.task-card {
  position: absolute;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.2rem;
  padding: 0.4rem 0.55rem 0.35rem 0.65rem;
  border: 1px solid rgba(110, 70, 30, 0.3);
  border-left: 5px solid #9a8a78;
  border-radius: 6px;
  background: #fffaf0;
  box-shadow: 0 1px 3px rgba(60, 35, 10, 0.15);
  text-align: left;
  cursor: pointer;
  transition:
    opacity 0.15s,
    box-shadow 0.15s,
    transform 0.15s;
}

.task-card:hover {
  box-shadow: 0 3px 8px rgba(60, 35, 10, 0.25);
  transform: translateY(-1px);
}

.task-card.is-ready {
  border-left-color: var(--guild-wax-green, #1f8a4c);
}

.task-card.is-blocked {
  background: #f6f0e4;
}

.task-card.is-done {
  border-left-color: #b9a88f;
  opacity: 0.6;
}

.task-card.is-chain {
  box-shadow:
    0 0 0 2px rgba(184, 134, 11, 0.55),
    0 1px 3px rgba(60, 35, 10, 0.15);
}

.task-card.is-selected {
  box-shadow:
    0 0 0 3px #20579a,
    0 3px 8px rgba(60, 35, 10, 0.25);
}

.task-card.is-dim {
  opacity: 0.25;
}

.task-name {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 0.85rem;
  line-height: 1.2;
  color: #2f1f10;
}

.task-meta {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  overflow: hidden;
  white-space: nowrap;
  font-size: 0.75rem;
  color: #6b4f3a;
}

.task-package {
  overflow: hidden;
  text-overflow: ellipsis;
}

.task-key {
  margin-left: auto;
}

/* ---------- detalhe ---------- */
.depmap-detail {
  position: absolute;
  z-index: 2;
  width: min(320px, calc(100% - 20px));
  max-height: calc(100% - 20px);
  overflow-y: auto;
  padding: 0.55rem 0.75rem;
  box-shadow: 0 6px 18px rgba(30, 20, 10, 0.25);
  border: 1px solid rgba(32, 87, 154, 0.35);
  border-left: 5px solid #20579a;
  border-radius: 8px;
  background: rgba(244, 248, 255, 0.97);
}

.depmap-detail.at-bottom {
  bottom: 10px;
}

.depmap-detail.at-top {
  top: 10px;
}

.depmap-detail.at-right {
  right: 10px;
}

.depmap-detail.at-left {
  left: 10px;
}

.detail-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.5rem;
}

.detail-name {
  font-size: 1rem;
  font-weight: 600;
  color: #1f2a44;
}

.detail-sub {
  font-size: 0.82rem;
  color: #4a5876;
}

.detail-list {
  margin: 0.4rem 0 0;
  padding-left: 1.1rem;
  font-size: 0.88rem;
  color: #2f3a52;
}

.depmap-note {
  margin: 0;
  font-size: 0.82rem;
  color: #6b4f3a;
}
</style>
