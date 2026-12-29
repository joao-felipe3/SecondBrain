<template>
  <!-- Cronograma de Ondas: o projeto inteiro no tempo, a janela perto de agora e a onda atual -->
  <v-sheet class="page-container schedule-spread" elevation="0" color="transparent" @click.stop>
    <v-sheet class="page schedule-page" elevation="0" color="transparent" @click.stop>
      <h3 class="page-title">📅 Cronograma de Ondas</h3>

      <div v-if="loading" class="schedule-loading">
        <v-progress-circular indeterminate color="#8a5a2b" />
      </div>

      <p v-else-if="error" class="schedule-empty">{{ error }}</p>

      <template v-else-if="schedule">
        <!-- No celular, a frase do topo vira uma placa -->
        <dl v-if="isPhone && plate.length" class="book-plate">
          <div v-for="item in plate" :key="item.label">
            <dt>{{ item.label }}</dt>
            <dd>{{ item.value }}</dd>
          </div>
        </dl>
        <p v-else class="schedule-lead">{{ sentence }}</p>

        <template v-if="schedule.range && schedule.waves.length">
          <!-- Projeto inteiro -->
          <section class="schedule-card">
            <h4 class="card-title">Projeto inteiro</h4>
            <div class="axis" :style="{ '--lanes': laneCount }">
              <div class="axis-labels">
                <span
                  v-for="m in lanedMarkers"
                  :key="m.kind"
                  class="marker-label"
                  :class="`kind-${m.kind}`"
                  :style="labelStyle(m)"
                  :title="`${m.label}: ${formatShortDate(m.date)}`"
                >
                  {{ m.label }} · {{ formatShortDate(m.date) }}
                </span>
              </div>
              <div class="axis-track">
                <span
                  v-for="w in schedule.waves"
                  :key="w.waveNumber"
                  class="wave-bar"
                  :class="[`state-${w.state}`, { 'is-empty': !w.detailed && w.state === 'future' }]"
                  :style="barStyle(w)"
                  :title="waveTitle(w)"
                ></span>
                <span
                  v-for="m in lanedMarkers"
                  :key="`line-${m.kind}`"
                  class="marker-line"
                  :class="`kind-${m.kind}`"
                  :style="{ left: `${m.left}%` }"
                ></span>
              </div>
              <div class="axis-years">
                <span v-if="showStartYear" class="year-edge">{{
                  new Date(schedule.range.start).getUTCFullYear()
                }}</span>
                <span v-for="t in ticks" :key="t.year" class="year-tick" :style="{ left: `${t.left}%` }">
                  {{ t.year }}
                </span>
              </div>
            </div>
            <div class="legend">
              <span><i class="swatch state-completed" />Concluída</span>
              <span><i class="swatch state-current" />Atual</span>
              <span><i class="swatch state-future" />Planejada</span>
              <span v-if="!isPhone" class="legend-hint"
                >Passe o mouse numa onda para ver datas e horas.</span
              >
            </div>
          </section>

          <!-- Perto de agora -->
          <section class="schedule-card">
            <h4 class="card-title">Perto de agora</h4>
            <ul class="near-list">
              <li v-for="w in near" :key="w.waveNumber" class="near-row" :class="`state-${w.state}`">
                <i v-if="isPhone" class="book-medal near-medal" aria-hidden="true">{{ w.waveNumber }}</i>
                <span class="near-name">
                  Onda {{ w.waveNumber }}
                  <small>{{ stateLabel(w.state) }}</small>
                </span>
                <span class="near-track">
                  <span class="near-bar" :style="nearBarStyle(w)">
                    <span
                      class="near-fill"
                      :style="{
                        width: `${w.hours > 0 ? Math.min(100, (w.doneHours / w.hours) * 100) : 0}%`,
                      }"
                    ></span>
                  </span>
                  <span
                    v-if="todayNear !== null"
                    class="near-today"
                    :style="{ left: `${todayNear}%` }"
                  ></span>
                </span>
                <span class="near-meta">
                  {{ formatShortDate(w.startDate) }} → {{ formatShortDate(w.endDate) }} ·
                  {{ formatHours(w.hours) }}
                  <template v-if="w.taskCount"> · {{ w.doneCount }}/{{ w.taskCount }} tarefas</template>
                  <template v-else-if="!w.detailed"> · a detalhar</template>
                </span>
              </li>
            </ul>
          </section>

          <!-- Onda atual em fatias -->
          <section v-if="schedule.current" class="schedule-card">
            <h4 class="card-title">
              Onda {{ schedule.current.waveNumber }} em fatias
              <small
                >{{ formatHours(schedule.current.doneHours) }} de
                {{ formatHours(schedule.current.hours) }} feitas</small
              >
            </h4>
            <ul class="slice-list">
              <li v-for="(s, i) in schedule.current.slices" :key="i" class="slice-row">
                <div class="slice-head">
                  <strong>{{ s.packageName }}</strong>
                  <span v-if="s.part" class="slice-part">parte {{ s.part }}</span>
                  <span class="slice-hours">{{ formatHours(s.hours) }}</span>
                </div>
                <p v-if="s.goal" class="slice-goal">{{ s.goal }}</p>
                <div class="slice-status">
                  <template v-if="s.detailed">
                    <span class="slice-progress">
                      <span
                        class="slice-progress-fill"
                        :style="{ width: `${s.taskCount ? (s.doneCount / s.taskCount) * 100 : 0}%` }"
                      ></span>
                    </span>
                    {{ s.doneCount }}/{{ s.taskCount }} tarefas
                  </template>
                  <template v-else>Ainda não detalhada em tarefas</template>
                </div>
              </li>
            </ul>
            <p v-if="schedule.current.slices.length === 0" class="schedule-empty">
              Esta onda não tem fatias de pacotes (planejamento antigo).
            </p>
          </section>
        </template>
      </template>
    </v-sheet>
  </v-sheet>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useApi } from '~/composables/api';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import {
  formatHours,
  formatShortDate,
  markerLanes,
  nearWaves,
  pct,
  scheduleSentence,
  stateLabel,
  waveBar,
  yearTicks,
  type LabelAnchor,
  type ScheduleWave,
  type WaveSchedule,
} from '~/features/projects/composables/useWaveSchedule';
import type { Project } from '~/models/Project';

const props = defineProps<{
  project: Partial<Project> | null;
  editing?: boolean;
}>();

const loading = ref(false);
const error = ref('');
const schedule = ref<WaveSchedule | null>(null);

// O id vem por props: o Gantt antigo procurava o id na rota (/projects não tem) e ficava vazio
const projectId = computed(() => {
  const p = props.project;
  return String(p?._id ?? p?.id ?? '');
});

const sentence = computed(() => (schedule.value ? scheduleSentence(schedule.value) : ''));
const { isPhone } = usePhoneLayout();
const plate = computed(() => {
  const s = schedule.value;
  const cur = s?.current;
  if (!s || !cur) return [];
  const actual = s.markers.find((m) => m.kind === 'finish_actual');
  const finish = actual ?? s.markers.find((m) => m.kind === 'finish_planned');
  return [
    { label: 'onda atual', value: `${cur.waveNumber} de ${s.waves.length}` },
    { label: 'fecha em', value: formatShortDate(cur.endDate).slice(0, 5) },
    {
      label: 'feitas nela',
      value: `${formatHours(cur.doneHours).slice(0, -1)} de ${formatHours(cur.hours)}`,
    },
    ...(finish
      ? [{ label: actual ? 'término real' : 'no planejado', value: formatShortDate(finish.date) }]
      : []),
  ];
});

const range = computed(() => schedule.value?.range ?? null);
const ticks = computed(() => (range.value ? yearTicks(range.value.start, range.value.end) : []));
const lanedMarkers = computed(() =>
  range.value ? markerLanes(schedule.value?.markers ?? [], range.value.start, range.value.end) : [],
);
const laneCount = computed(() => Math.max(1, ...lanedMarkers.value.map((m) => m.lane + 1)));

const near = computed(() => nearWaves(schedule.value?.waves ?? []));
const nearRange = computed(() => {
  const list = near.value;
  if (list.length === 0) return null;
  return { start: list[0]!.startDate, end: list[list.length - 1]!.endDate };
});
const todayNear = computed(() => {
  const today = schedule.value?.markers.find((m) => m.kind === 'today');
  const r = nearRange.value;
  if (!today || !r) return null;
  const t = new Date(today.date).getTime();
  if (t < new Date(r.start).getTime() || t > new Date(r.end).getTime()) return null;
  return pct(today.date, r.start, r.end);
});

// Rótulos perto das bordas se alinham para dentro (senão saem cortados do cartão)
function labelStyle(m: { left: number; lane: number; anchor: LabelAnchor }) {
  const shift = m.anchor === 'end' ? '-100%' : m.anchor === 'start' ? '0%' : '-50%';
  return { left: `${m.left}%`, top: `${m.lane * 18}px`, transform: `translateX(${shift})` };
}

// O ano de início some quando a primeira virada de ano está colada nele
const showStartYear = computed(() => (ticks.value[0]?.left ?? 100) > 7);

function barStyle(w: ScheduleWave) {
  const r = range.value!;
  const { left, width } = waveBar(w, r.start, r.end);
  return { left: `${left}%`, width: `${width}%` };
}

function nearBarStyle(w: ScheduleWave) {
  const r = nearRange.value!;
  const { left, width } = waveBar(w, r.start, r.end, 2);
  return { left: `${left}%`, width: `${width}%` };
}

function waveTitle(w: ScheduleWave): string {
  const tasks = w.taskCount ? ` · ${w.doneCount}/${w.taskCount} tarefas` : '';
  const pkgs = w.packages.length ? `\n${w.packages.join(', ')}` : '';
  return `Onda ${w.waveNumber} (${stateLabel(w.state)}) · ${formatShortDate(w.startDate)} → ${formatShortDate(
    w.endDate,
  )} · ${formatHours(w.hours)}${tasks}${pkgs}`;
}

async function load() {
  if (!projectId.value) return;
  loading.value = true;
  error.value = '';
  try {
    const { data, error: err } = await useApi(`/projects/${projectId.value}/schedule`).get();
    if (err || !data) {
      error.value = 'Não foi possível montar o cronograma agora.';
      return;
    }
    schedule.value = data as WaveSchedule;
  } finally {
    loading.value = false;
  }
}

onMounted(load);
watch(projectId, load);
</script>

<style scoped>
/* Folha dupla presa à altura do livro, conteúdo empilhado do topo */
.schedule-spread {
  position: absolute;
  inset: 0;
  display: flex;
  padding: 0.5rem;
  height: auto;
  min-height: 0;
}

.schedule-spread::before {
  display: none;
}

.page.schedule-page {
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

.page.schedule-page > * {
  flex-shrink: 0;
}

/* o livro justifica o texto das páginas; aqui abriria buracos entre as palavras */
.page.schedule-page :is(p, li, span, small, strong, h4) {
  text-align: left !important;
}

.page-title {
  margin: 0 !important;
  font-size: 1.1rem;
}

.schedule-loading {
  display: grid;
  place-items: center;
  padding: 3rem 0;
}

.schedule-lead {
  margin: 0;
  font-size: 0.98rem;
  color: #3d2814;
}

.schedule-empty {
  margin: 0;
  font-size: 0.9rem;
  color: #6b4f3a;
}

.schedule-card {
  padding: 0.65rem 0.85rem;
  border: 1px solid rgba(110, 70, 30, 0.25);
  border-radius: 8px;
  background: rgba(255, 252, 244, 0.9);
}

.card-title {
  display: flex;
  align-items: baseline;
  gap: 0.6rem;
  margin: 0 0 0.5rem;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1rem;
  font-weight: 400;
  color: #5a3416;
}

.card-title small {
  font-family: inherit;
  font-size: 0.8rem;
  color: #6b4f3a;
}

/* ---------- eixo do projeto inteiro ---------- */
.axis {
  position: relative;
  padding: 0 0.4rem;
}

.axis-labels {
  position: relative;
  height: calc(var(--lanes) * 18px + 4px);
}

.marker-label {
  position: absolute;
  transform: translateX(-50%);
  white-space: nowrap;
  font-size: 0.72rem;
  line-height: 16px;
  padding: 0 0.3rem;
  border-radius: 4px;
  background: rgba(255, 252, 244, 0.95);
  color: #5a3416;
}

.axis-track {
  position: relative;
  height: 26px;
  border-radius: 4px;
  background: repeating-linear-gradient(90deg, rgba(110, 70, 30, 0.06) 0 2px, transparent 2px 10px);
}

.wave-bar {
  position: absolute;
  top: 4px;
  bottom: 4px;
  border-right: 1px solid rgba(255, 255, 255, 0.7);
  background: #e7d9bc;
}

.wave-bar.state-completed {
  background: var(--guild-wax-green, #1f8a4c);
}

.wave-bar.state-current {
  top: 0;
  bottom: 0;
  background: var(--guild-wax-blue, #20579a);
  box-shadow: 0 0 0 2px #fde68a;
  z-index: 1;
}

.wave-bar.state-future {
  background: #d9c49b;
}

.wave-bar.is-empty {
  background: #eadfc6;
}

.marker-line {
  position: absolute;
  top: -6px;
  bottom: -6px;
  width: 0;
  border-left: 2px solid #8a6a4a;
  z-index: 2;
}

.kind-today {
  border-color: var(--guild-wax-blue, #20579a) !important;
}

.marker-label.kind-today {
  color: var(--guild-wax-blue, #20579a);
  font-weight: 700;
}

.kind-deadline {
  border-color: var(--guild-wax-red, #a61b2b) !important;
}

.marker-label.kind-deadline {
  color: var(--guild-wax-red, #a61b2b);
  font-weight: 700;
}

.marker-line.kind-finish_planned,
.marker-line.kind-finish_actual,
.marker-line.kind-milestone {
  border-left-style: dashed;
}

.marker-label.kind-finish_actual {
  color: #8a4f00;
}

.axis-years {
  position: relative;
  height: 18px;
  margin-top: 4px;
  font-size: 0.72rem;
  color: #6b4f3a;
}

.year-edge {
  position: absolute;
  left: 0;
}

.year-tick {
  position: absolute;
  transform: translateX(-50%);
}

.year-tick::before {
  content: '';
  position: absolute;
  left: 50%;
  bottom: 100%;
  height: 6px;
  border-left: 1px solid rgba(110, 70, 30, 0.45);
}

.legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 1rem;
  margin-top: 0.4rem;
  font-size: 0.78rem;
  color: #6b4f3a;
}

.legend .swatch {
  display: inline-block;
  width: 14px;
  height: 10px;
  margin-right: 0.3rem;
  border-radius: 2px;
  vertical-align: middle;
}

.swatch.state-completed {
  background: var(--guild-wax-green, #1f8a4c);
}

.swatch.state-current {
  background: var(--guild-wax-blue, #20579a);
}

.swatch.state-future {
  background: #d9c49b;
}

.legend-hint {
  margin-left: auto;
  font-style: italic;
}

/* ---------- perto de agora ---------- */
.near-list {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.near-row {
  display: grid;
  grid-template-columns: 110px minmax(0, 1fr) minmax(0, 260px);
  align-items: center;
  gap: 0.6rem;
}

.near-name {
  display: flex;
  flex-direction: column;
  font-weight: 600;
  font-size: 0.88rem;
  color: #3d2814;
}

.near-name small {
  font-weight: 400;
  font-size: 0.74rem;
  color: #6b4f3a;
}

.near-track {
  position: relative;
  height: 18px;
}

.near-bar {
  position: absolute;
  top: 2px;
  bottom: 2px;
  overflow: hidden;
  border-radius: 4px;
  background: #e7d9bc;
}

.state-current .near-bar {
  background: rgba(32, 87, 154, 0.25);
  box-shadow: 0 0 0 1px var(--guild-wax-blue, #20579a);
}

.state-completed .near-bar {
  background: rgba(31, 138, 76, 0.3);
}

.near-fill {
  display: block;
  height: 100%;
  background: var(--guild-wax-blue, #20579a);
}

.state-completed .near-fill {
  background: var(--guild-wax-green, #1f8a4c);
}

.near-today {
  position: absolute;
  top: -3px;
  bottom: -3px;
  border-left: 2px solid var(--guild-wax-blue, #20579a);
}

.near-meta {
  font-size: 0.78rem;
  color: #6b4f3a;
}

/* ---------- fatias da onda atual ---------- */
.slice-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.slice-row {
  padding: 0.5rem 0.65rem;
  border: 1px solid rgba(110, 70, 30, 0.2);
  border-radius: 6px;
  background: #fffaf0;
}

.slice-head {
  display: flex;
  align-items: baseline;
  gap: 0.4rem;
  font-size: 0.9rem;
  color: #2f1f10;
}

.slice-part {
  font-size: 0.74rem;
  color: #8a5a2b;
}

.slice-hours {
  margin-left: auto;
  font-size: 0.8rem;
  color: #6b4f3a;
}

.slice-goal {
  margin: 0.2rem 0 0;
  font-size: 0.82rem;
  color: #4a3520;
}

.slice-status {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin-top: 0.35rem;
  font-size: 0.76rem;
  color: #6b4f3a;
}

.slice-progress {
  flex: 0 0 80px;
  height: 6px;
  overflow: hidden;
  border-radius: 3px;
  background: #e7d9bc;
}

.slice-progress-fill {
  display: block;
  height: 100%;
  background: var(--guild-wax-green, #1f8a4c);
}

@media (max-width: 760px) {
  .near-row {
    grid-template-columns: 80px minmax(0, 1fr);
  }

  .near-meta {
    grid-column: 1 / -1;
  }
}
</style>
