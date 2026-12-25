<template>
  <div class="wbs-tree-container">
    <div class="forge-map">
      <div class="map-header">
        <div>
          <div class="map-title">🗺️ Mapa da Forja</div>
          <div class="map-subtitle">
            {{ leafNodes.length }} {{ leafNodes.length === 1 ? 'pacote' : 'pacotes' }} • {{ totalTasks }}
            {{ totalTasks === 1 ? 'missão' : 'missões' }}
          </div>
        </div>

        <div class="map-zoom">
          <v-btn
            icon="mdi-magnify-plus-outline"
            size="small"
            variant="text"
            aria-label="Aproximar"
            :disabled="zoom >= MAX_ZOOM"
            @click="zoomIn"
          />
          <span class="map-zoom-value">{{ (zoom * 100).toFixed(0) }}%</span>
          <v-btn
            icon="mdi-magnify-minus-outline"
            size="small"
            variant="text"
            aria-label="Afastar"
            :disabled="zoom <= MIN_ZOOM"
            @click="zoomOut"
          />
          <v-btn
            icon="mdi-image-filter-center-focus"
            size="small"
            variant="text"
            aria-label="Centralizar"
            @click="resetZoom"
          />
        </div>
      </div>

      <div class="map-canvas">
        <div ref="chartContainer" style="width: 100%; height: 100%" />
      </div>

      <!-- Legenda: prioridade pela cor da cera -->
      <div class="map-legend">
        <span class="legend-item"><span class="wax wax--red" />P1 Crítica</span>
        <span class="legend-item"><span class="wax wax--orange" />P2 Alta</span>
        <span class="legend-item"><span class="wax wax--blue" />P3 Média</span>
        <span class="legend-item"><span class="wax wax--green" />P4 Baixa</span>
        <span class="legend-sep" aria-hidden="true" />
        <span class="legend-item"><span class="wax wax--gold" />Pacote atual</span>
        <span class="legend-item"><span class="wax wax--bronze" />Tema</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount, onMounted } from 'vue';
import type { PropType } from 'vue';
// só as peças da árvore: a biblioteca inteira pesa perto de 1,5 MB
import { init, use, type ECharts } from 'echarts/core';
import { TreeChart } from 'echarts/charts';
import { TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { TaskLike } from '~/models/Task';

use([TreeChart, TooltipComponent, CanvasRenderer]);

interface WBSNode {
  _id?: string;
  name: string;
  description?: string;
  level: number;
  estimatedHours: number;
  children?: WBSNode[];
}

interface LeafNode {
  node: WBSNode;
  path: string;
  level: number;
  generatedTasks?: TaskLike[];
  generatedHours?: number;
}

const props = defineProps({
  leafNodes: { type: Array as PropType<LeafNode[]>, default: () => [] },
  currentIndex: { type: Number, default: 0 },
});

const emit = defineEmits<{
  (e: 'leaf-clicked', leafNode: LeafNode): void;
  (e: 'task-clicked', task: TaskLike): void;
}>();

const chartContainer = ref<HTMLElement>();
let chart: ECharts | null = null;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2;
const zoom = ref(1);

const totalTasks = computed(() =>
  props.leafNodes.reduce((sum, leaf) => sum + (leaf.generatedTasks?.length || 0), 0),
);

// Paleta do mapa: tinta de pena, ouro do pacote, bronze dos temas
const INK = '#3d2814';
const GOLD = '#c9952b';
const BRONZE = '#8a5a2b';

function getPriorityColor(priority: number): string {
  const colors: Record<number, string> = {
    1: '#a61b2b', // Crítica - cera vermelha
    2: '#d9651a', // Alta - cera de tocha
    3: '#20579a', // Média - cera azul
    4: '#1f8a4c', // Baixa - cera verde
  };
  return colors[priority] || '#7a6a58';
}

function getMicroTaskTypeIcon(type = ''): string {
  const icons: Record<string, string> = {
    prepare: '📋',
    practice: '⚙️',
    produce: '📝',
    test: '✅',
    consolidate: '🎯',
    review: '👀',
  };
  return icons[type] || '•';
}

function handleChartClick(params: { data?: unknown }) {
  // Check if clicked on a node
  if (params.data) {
    const currentLeaf = props.leafNodes[props.currentIndex];
    if (currentLeaf) {
      emit('leaf-clicked', currentLeaf);
    }
  }
}

function buildTreeData() {
  if (props.leafNodes.length === 0) {
    return {
      name: 'Sem pacotes',
      children: [],
      itemStyle: { color: '#9c8a70' },
    };
  }

  const leafNodes = props.leafNodes;
  const currentLeaf = leafNodes[props.currentIndex];

  if (!currentLeaf || !currentLeaf.generatedTasks?.length) {
    return {
      name: `📦 ${currentLeaf?.node.name || 'Carregando...'}`,
      children: [],
      itemStyle: { color: GOLD, borderColor: INK, borderWidth: 1.5 },
    };
  }

  // Group tasks by theme or type
  const tasksByTheme = new Map<string, TaskLike[]>();
  for (const task of currentLeaf.generatedTasks) {
    const theme = String(task.themeTag || 'Outros').trim() || 'Outros';
    if (!tasksByTheme.has(theme)) {
      tasksByTheme.set(theme, []);
    }
    tasksByTheme.get(theme)!.push(task);
  }

  // Build tree structure
  const children = Array.from(tasksByTheme.entries()).map(([theme, tasks]) => ({
    name: `${theme} (${tasks.length})`,
    children: tasks.map((task) => ({
      name: `${getMicroTaskTypeIcon(task.microTaskType)} ${task.name}`,
      itemStyle: {
        color: getPriorityColor(task.priority || 3),
        borderColor: 'rgba(40, 20, 6, 0.6)',
        borderWidth: 1,
      },
      symbolSize: Math.max(20, Math.min(35, (task.pomodorosPlanned || 1) * 5)),
      value: `${task.pomodorosPlanned}🍅 ${task.cognitiveMode}`,
    })),
    itemStyle: {
      color: BRONZE,
      borderColor: INK,
      borderWidth: 1,
    },
  }));

  return {
    name: `📦 ${currentLeaf.node.name}`,
    children,
    itemStyle: {
      color: GOLD,
      borderColor: INK,
      borderWidth: 1.5,
    },
  };
}

function buildChartOption() {
  const treeData = buildTreeData();

  return {
    textStyle: { fontFamily: "'Poppins', sans-serif" },
    tooltip: {
      trigger: 'item',
      triggerOn: 'mousemove',
      backgroundColor: 'rgba(250, 240, 215, 0.97)',
      borderColor: 'rgba(110, 70, 30, 0.5)',
      textStyle: { color: INK },
      formatter: (params: { name: string; data: { value?: string } }) => {
        if (params.data.value) {
          return `
            <div style="padding: 8px;">
              <strong>${params.name}</strong><br>
              <span style="font-size: 12px; color: #7a5a3a;">${params.data.value}</span>
            </div>
          `;
        }
        return params.name;
      },
    },
    series: [
      {
        type: 'tree',
        data: [treeData],
        top: '10%',
        left: '8%',
        bottom: '10%',
        // espaço para os nomes das missões (rótulos à direita das folhas)
        right: '32%',
        symbol: 'circle',
        symbolSize: [25, 25],
        initialTreeDepth: 2,
        roam: true, // Enable panning and zooming
        zoom: zoom.value,
        scaleLimit: { min: MIN_ZOOM, max: MAX_ZOOM },
        // galhos em tinta de pena
        lineStyle: { color: 'rgba(91, 62, 35, 0.55)', width: 1.4, curveness: 0.5 },
        label: {
          position: 'top',
          verticalAlign: 'middle',
          align: 'center',
          fontSize: 12,
          color: INK,
          fontFamily: "'Irish Grover', 'Cinzel', serif",
        },
        leaves: {
          label: {
            position: 'right',
            align: 'left',
            fontSize: 10,
            color: INK,
            fontFamily: "'Poppins', sans-serif",
          },
        },
        emphasis: {
          focus: 'descendant',
          itemStyle: {
            borderWidth: 3,
            borderColor: '#e8b923',
            opacity: 1,
            shadowBlur: 10,
            shadowColor: 'rgba(232, 185, 35, 0.8)',
          },
          label: {
            fontSize: 12,
            fontWeight: 'bold',
          },
        },
        animationDuration: 750,
        animationEasing: 'cubicOut',
      },
    ],
  };
}

function initChart() {
  if (!chartContainer.value) return;

  chart = init(chartContainer.value);
  chart.setOption(buildChartOption());

  // Add click event listener to chart
  chart.on('click', handleChartClick);
  chart.on('treeroam', followRoam);

  window.addEventListener('resize', handleResize);
}

function handleResize() {
  chart?.resize();
}

function updateChart() {
  if (chart) {
    chart.setOption(buildChartOption(), true);
  }
}

/** O zoom do próprio gráfico: aumenta nós, nomes e galhos juntos. */
function setZoom(value: number) {
  zoom.value = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 10) / 10));
  chart?.setOption({ series: [{ zoom: zoom.value }] });
}

const zoomIn = () => setZoom(zoom.value + 0.2);
const zoomOut = () => setZoom(zoom.value - 0.2);

/** A roda do mouse também aproxima: o número na tela e os botões seguem de onde ela parou. */
function followRoam() {
  const option = chart?.getOption() as { series?: { zoom?: number }[] } | undefined;
  zoom.value = option?.series?.[0]?.zoom ?? zoom.value;
}

function resetZoom() {
  zoom.value = 1;
  updateChart();
}

onMounted(() => {
  initChart();
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize);
  chart?.dispose();
  chart = null;
});

watch(
  () => props.currentIndex,
  () => {
    updateChart();
  },
);

watch(
  () => props.leafNodes,
  () => {
    updateChart();
  },
  { deep: true },
);
</script>

<style scoped>
.wbs-tree-container {
  width: 100%;
}

/* mapa em pergaminho, com borda de tinta */
.forge-map {
  overflow: hidden;
  border: 1px solid rgba(110, 70, 30, 0.45);
  border-radius: 8px;
  background: radial-gradient(
    ellipse at 50% 45%,
    rgba(255, 250, 232, 0.95) 0%,
    rgba(236, 214, 170, 0.92) 100%
  );
  box-shadow:
    inset 0 0 26px rgba(120, 80, 40, 0.28),
    0 4px 12px rgba(60, 35, 10, 0.2);
  color: var(--guild-parchment-ink);
}

.map-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.7rem 1rem 0.5rem;
  border-bottom: 1px dashed rgba(110, 70, 30, 0.35);
}

.map-title {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.1rem;
}

.map-subtitle {
  font-size: 0.75rem;
  color: hsl(25, 25%, 40%);
}

.map-zoom {
  display: flex;
  align-items: center;
  gap: 0.15rem;
  color: hsl(25, 35%, 30%);
}

.map-zoom-value {
  min-width: 38px;
  font-size: 0.75rem;
  text-align: center;
}

.map-canvas {
  position: relative;
  height: 300px;
  overflow: hidden;
}

.map-legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 0.9rem;
  padding: 0.55rem 1rem;
  border-top: 1px dashed rgba(110, 70, 30, 0.35);
  font-size: 0.75rem;
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}

.legend-sep {
  width: 1px;
  height: 14px;
  background: rgba(110, 70, 30, 0.35);
}

/* gota de cera da legenda */
.wax {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, rgba(255, 255, 255, 0.5), transparent 55%), var(--wax);
  box-shadow: inset 0 -1px 2px rgba(0, 0, 0, 0.35);
}

.wax--red {
  --wax: #a61b2b;
}

.wax--orange {
  --wax: #d9651a;
}

.wax--blue {
  --wax: #20579a;
}

.wax--green {
  --wax: #1f8a4c;
}

.wax--gold {
  --wax: #c9952b;
}

.wax--bronze {
  --wax: #8a5a2b;
}
</style>
