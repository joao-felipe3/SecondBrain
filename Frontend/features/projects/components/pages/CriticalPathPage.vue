<template>
  <!--
    Ritmo & Prazo (antigo "Caminho Crítico"). Para uma pessoa só, planejando em ondas, as perguntas
    que importam são "o que eu faço agora?" (esquerda) e "vou chegar no prazo?" (direita).
  -->
  <v-sheet class="page-container pace-spread" elevation="0" color="transparent" @click.stop>
    <!-- LEFT PAGE: Próximos passos -->
    <v-sheet class="page pace-page" elevation="0" color="transparent" @click.stop>
      <h3 class="page-title">🧭 Próximos passos</h3>

      <div v-if="loading" class="pace-loading">
        <v-progress-circular indeterminate color="primary" size="28" />
      </div>

      <template v-else-if="overview">
        <p class="pace-lead">
          {{ openCount }} {{ openCount === 1 ? 'tarefa aberta' : 'tarefas abertas' }} no horizonte, na
          ordem em que fazem sentido.
        </p>

        <section class="pace-card">
          <h4 class="pace-card-title">✅ Liberadas agora</h4>
          <ol v-if="overview.nextSteps.ready.length" class="step-list">
            <li v-for="(step, idx) in readyShown" :key="step.id" class="step-item">
              <span class="step-index">{{ idx + 1 }}</span>
              <span class="step-name">{{ step.name }}</span>
              <span class="step-meta">
                <span v-if="step.waveNumber" class="step-wave">Onda {{ step.waveNumber }}</span>
                {{ formatHours(step.hours) }}
              </span>
            </li>
          </ol>
          <p v-else class="pace-empty">
            Nenhuma tarefa aberta no horizonte. Detalhe a próxima onda na página "EAP (WBS) & Ondas".
          </p>
          <p v-if="hiddenReady > 0" class="pace-more">+ {{ hiddenReady }} liberadas</p>
        </section>

        <section v-if="overview.nextSteps.blocked.length" class="pace-card">
          <h4 class="pace-card-title">🔒 Esperando outras tarefas</h4>
          <ul class="step-list">
            <li v-for="step in blockedShown" :key="step.id" class="step-item is-blocked">
              <span class="step-name">{{ step.name }}</span>
              <span class="step-wait">espera: {{ step.blockedBy.map((b) => b.name).join(', ') }}</span>
            </li>
          </ul>
          <p v-if="hiddenBlocked > 0" class="pace-more">+ {{ hiddenBlocked }} esperando</p>
        </section>

        <p v-if="overview.nextSteps.cycleEdges > 0" class="pace-note">
          {{ overview.nextSteps.cycleEdges }} tarefa(s) dependem umas das outras em círculo; foram
          tratadas como liberadas.
        </p>
        <p class="pace-note">
          As dependências entre as tarefas são inferidas sozinhas quando você detalha uma onda.
        </p>
      </template>

      <p v-else-if="error" class="pace-empty">{{ error }}</p>
    </v-sheet>

    <!-- RIGHT PAGE: Prazo & folga -->
    <v-sheet class="page pace-page" elevation="0" color="transparent" @click.stop>
      <h3 class="page-title">⏳ Prazo & folga</h3>

      <div v-if="loading" class="pace-loading">
        <v-progress-circular indeterminate color="primary" size="28" />
      </div>

      <template v-else-if="overview">
        <section class="pace-verdict" :class="`is-${overview.forecast.status}`">
          <v-icon size="30" class="verdict-icon">{{ meta.icon }}</v-icon>
          <div>
            <div class="verdict-label">{{ meta.label }}</div>
            <p class="verdict-text">{{ sentence }}</p>
          </div>
        </section>

        <section class="pace-card">
          <div class="work-bar-label">
            <span>Trabalho feito</span>
            <strong
              >{{ formatHours(overview.forecast.doneHours) }} de
              {{ formatHours(overview.forecast.totalHours) }}</strong
            >
          </div>
          <div
            class="work-bar"
            role="progressbar"
            :aria-valuenow="donePct"
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <div class="work-bar-fill" :style="{ width: `${donePct}%` }" />
          </div>
          <div class="work-bar-label sub">
            Faltam {{ formatHours(overview.forecast.remainingHours) }} · prazo
            {{ formatDateBr(overview.forecast.deadline) }}
          </div>
          <v-btn
            variant="flat"
            size="small"
            class="guild-btn guild-btn--wood log-session"
            prepend-icon="mdi-timer-plus-outline"
            @click="logging = true"
          >
            Registrar sessão
          </v-btn>
          <v-btn
            variant="flat"
            size="small"
            class="guild-btn guild-btn--wood log-session"
            prepend-icon="mdi-target"
            data-testid="open-result"
            @click="logResult = true"
          >
            Registrar resultado
          </v-btn>
          <v-btn
            variant="flat"
            size="small"
            class="guild-btn guild-btn--gold log-session"
            prepend-icon="mdi-compass-outline"
            data-testid="open-review"
            @click="reviewing = true"
          >
            Revisar plano
          </v-btn>
          <v-btn
            variant="flat"
            size="small"
            class="guild-btn guild-btn--wood log-session"
            prepend-icon="mdi-clipboard-check-outline"
            data-testid="open-norms"
            @click="norms = true"
          >
            Requisitos legais
          </v-btn>
          <v-btn
            variant="flat"
            size="small"
            class="guild-btn guild-btn--wood log-session"
            prepend-icon="mdi-scale-balance"
            data-testid="open-calibration"
            @click="calibrating = true"
          >
            Calibrar horas
          </v-btn>
        </section>

        <section class="pace-card pace-compare">
          <div class="compare-row">
            <span class="compare-label">Ritmo planejado</span>
            <span class="compare-pace">{{ fmtPace(overview.forecast.weeklyPlanned) }}</span>
            <span class="compare-finish">
              termina {{ formatDateBr(overview.forecast.finishAtPlannedPace) }}
              <small>{{ slackText(overview.forecast.slackWeeksPlanned) }}</small>
            </span>
          </div>
          <div class="compare-row">
            <span class="compare-label">Ritmo real <small>(4 semanas)</small></span>
            <span class="compare-pace">{{
              overview.forecast.weeklyActual === null ? '—' : fmtPace(overview.forecast.weeklyActual)
            }}</span>
            <span class="compare-finish">
              <template v-if="overview.forecast.weeklyActual !== null">
                termina {{ formatDateBr(overview.forecast.finishAtActualPace) }}
                <small>{{ slackText(overview.forecast.slackWeeksActual) }}</small>
              </template>
              <small v-else>ainda sem horas registradas</small>
            </span>
          </div>
          <p v-if="overview.forecast.requiredWeekly !== null" class="compare-required">
            Para cumprir o prazo a partir de hoje:
            <strong>{{ fmtPace(overview.forecast.requiredWeekly) }}</strong>
          </p>
        </section>

        <p
          v-if="waveText"
          class="pace-note"
          :class="{ 'is-alert': (overview.forecast.currentWave?.delayDays ?? 0) > 0 }"
        >
          {{ waveText }}
        </p>

        <!-- Curva S: planejado × realizado, na mesma base da previsão (antes ficava no painel EVM) -->
        <details class="pace-card pace-curve">
          <summary class="pace-card-title">📈 Curva S: planejado × realizado</summary>
          <p class="curve-sentence">{{ curveText }}</p>
          <svg
            v-if="overview.curve && overview.curve.points.length > 1"
            class="curve-chart"
            :viewBox="`0 0 ${CURVE_W} ${CURVE_H}`"
            preserveAspectRatio="none"
            role="img"
            :aria-label="curveText"
          >
            <path :d="paths.planned" class="curve-planned" />
            <path :d="paths.actual" class="curve-actual" />
          </svg>
          <div v-if="overview.curve && overview.curve.points.length > 1" class="curve-legend">
            <span><i class="swatch planned" />Planejado</span>
            <span><i class="swatch actual" />Realizado</span>
            <span class="curve-range">{{ formatDateBr(overview.curve.points[0]!.week) }} → hoje</span>
          </div>
        </details>
      </template>

      <p v-else-if="error" class="pace-empty">{{ error }}</p>
    </v-sheet>

    <StudySessionDialog v-if="projectId" v-model="logging" :project-id="projectId" />
    <ResultDialog v-if="projectId" v-model="logResult" :project-id="projectId" />
    <PlanReviewDialog v-if="projectId" v-model="reviewing" :project-id="projectId" />
    <NormsChecklistDialog v-if="projectId" v-model="norms" :project-id="projectId" />
    <CalibrationDialog
      v-if="projectId"
      v-model="calibrating"
      :project-id="projectId"
      @review="reviewing = true"
    />
  </v-sheet>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useApi } from '~/composables/api';
import StudySessionDialog from '~/features/projects/components/dialogs/StudySessionDialog.vue';
import ResultDialog from '~/features/projects/components/dialogs/ResultDialog.vue';
import CalibrationDialog from '~/features/projects/components/dialogs/CalibrationDialog.vue';
import NormsChecklistDialog from '~/features/projects/components/dialogs/NormsChecklistDialog.vue';
import PlanReviewDialog from '~/features/projects/components/dialogs/PlanReviewDialog.vue';
import { projectDataVersion } from '~/features/projects/composables/useStudySession';
import {
  curvePaths,
  curveSentence,
  currentWaveText,
  forecastSentence,
  formatDateBr,
  slackText,
  statusMeta,
  type NextSteps,
  type PaceCurve,
  type PaceForecast,
} from '~/features/projects/composables/usePace';
import type { Project } from '~/models/Project';

const props = defineProps<{
  project: Partial<Project> | null;
  editing?: boolean;
}>();

const READY_LIMIT = 8;
const BLOCKED_LIMIT = 5;

const logging = ref(false);
const logResult = ref(false);
const reviewing = ref(false);
const norms = ref(false);
const calibrating = ref(false);
const loading = ref(false);
const error = ref('');
const overview = ref<{ forecast: PaceForecast; nextSteps: NextSteps; curve?: PaceCurve } | null>(null);

const projectId = computed(() => {
  const p = props.project;
  return String(p?._id ?? p?.id ?? '');
});

const readyShown = computed(() => overview.value?.nextSteps.ready.slice(0, READY_LIMIT) ?? []);
const blockedShown = computed(() => overview.value?.nextSteps.blocked.slice(0, BLOCKED_LIMIT) ?? []);
const hiddenReady = computed(() =>
  Math.max(0, (overview.value?.nextSteps.ready.length ?? 0) - READY_LIMIT),
);
const hiddenBlocked = computed(() =>
  Math.max(0, (overview.value?.nextSteps.blocked.length ?? 0) - BLOCKED_LIMIT),
);
const openCount = computed(
  () => (overview.value?.nextSteps.ready.length ?? 0) + (overview.value?.nextSteps.blocked.length ?? 0),
);

const meta = computed(() => statusMeta(overview.value?.forecast.status ?? 'no_plan'));
const sentence = computed(() => (overview.value ? forecastSentence(overview.value.forecast) : ''));
const waveText = computed(() => (overview.value ? currentWaveText(overview.value.forecast) : ''));
const donePct = computed(() => {
  const f = overview.value?.forecast;
  return f && f.totalHours > 0 ? Math.min(100, Math.round((f.doneHours / f.totalHours) * 100)) : 0;
});

const CURVE_W = 300;
const CURVE_H = 90;
const curveText = computed(() => curveSentence(overview.value?.curve));
const paths = computed(() => curvePaths(overview.value?.curve?.points ?? [], CURVE_W, CURVE_H));

const formatHours = (h: number) => `${Number.isInteger(h) ? h : h.toFixed(1).replace('.', ',')}h`;
const fmtPace = (h: number) => `${formatHours(h)}/semana`;

async function load() {
  if (!projectId.value) return;
  // ao recarregar depois de um registro, os números antigos ficam na tela até chegarem os novos
  loading.value = !overview.value;
  error.value = '';
  try {
    const { get } = useApi(`/projects/${projectId.value}/pace`);
    const { data, error: err } = await get();
    if (err || !data) {
      error.value = 'Não foi possível calcular o ritmo do projeto agora.';
      return;
    }
    overview.value = data as { forecast: PaceForecast; nextSteps: NextSteps; curve?: PaceCurve };
  } finally {
    loading.value = false;
  }
}

onMounted(load);
watch(projectId, () => {
  overview.value = null;
  load();
});
watch(projectDataVersion, load);
</script>

<style scoped>
/* Duas folhas, conteúdo empilhado do topo (o .page global é uma grade que esticava o título) */
.pace-spread {
  position: absolute;
  inset: 0;
  height: auto;
  min-height: 0;
  gap: 1rem;
  padding: 0.5rem;
}

.page.pace-page {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-height: 0;
  height: 100%;
  overflow-y: auto;
  text-align: left;
}

.page.pace-page > * {
  flex-shrink: 0;
}

.page-title {
  margin-bottom: 0 !important;
}

.pace-loading {
  display: grid;
  place-items: center;
  padding: 2rem 0;
}

.pace-lead {
  margin: 0;
  font-size: 0.95rem;
  color: #4a3520;
}

.pace-card {
  padding: 0.75rem 0.9rem;
  border: 1px solid rgba(110, 70, 30, 0.25);
  border-radius: 8px;
  background: rgba(255, 252, 244, 0.85);
}

.pace-card-title {
  margin: 0 0 0.5rem;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1rem;
  font-weight: 400;
  color: #5a3416;
}

.step-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.step-item {
  display: flex;
  align-items: baseline;
  gap: 0.55rem;
  padding: 0.4rem 0;
  font-size: 0.92rem;
}

.step-item + .step-item {
  border-top: 1px dashed rgba(110, 70, 30, 0.22);
}

.step-index {
  flex: none;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  font-size: 0.75rem;
  font-weight: 700;
  color: #fff;
  background: var(--guild-wax-blue, #20579a);
}

.step-name {
  flex: 1;
  min-width: 0;
}

.step-meta {
  flex: none;
  font-size: 0.8rem;
  color: #6b4f3a;
}

.step-wave {
  margin-right: 0.35rem;
  padding: 0 0.4rem;
  border-radius: 999px;
  background: rgba(32, 87, 154, 0.12);
  color: #20579a;
}

.step-item.is-blocked {
  flex-direction: column;
  gap: 0.1rem;
}

.step-wait {
  font-size: 0.8rem;
  color: #8a5a2b;
}

.pace-empty {
  margin: 0;
  font-size: 0.9rem;
  color: #6b4f3a;
}

.pace-more {
  margin: 0.35rem 0 0;
  font-size: 0.8rem;
  color: #6b4f3a;
}

.pace-note {
  margin: 0;
  font-size: 0.8rem;
  color: #6b4f3a;
}

.pace-note.is-alert {
  padding: 0.5rem 0.7rem;
  border-left: 4px solid var(--guild-wax-red, #a61b2b);
  border-radius: 4px;
  background: rgba(166, 27, 43, 0.07);
  color: #7a1a22;
}

/* ---------- veredito ---------- */
.pace-verdict {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 0.85rem 1rem;
  border-radius: 8px;
  border-left: 6px solid #64748b;
  background: rgba(100, 116, 139, 0.1);
}

.pace-verdict.is-on_track {
  border-left-color: var(--guild-wax-green, #1f8a4c);
  background: rgba(31, 138, 76, 0.1);
}

.pace-verdict.is-tight {
  border-left-color: var(--guild-wax-gold, #c9952b);
  background: rgba(201, 149, 43, 0.14);
}

.pace-verdict.is-late {
  border-left-color: var(--guild-wax-red, #a61b2b);
  background: rgba(166, 27, 43, 0.1);
}

.verdict-label {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.2rem;
  color: #3d2814;
}

.verdict-text {
  margin: 0.15rem 0 0;
  font-size: 0.92rem;
  color: #3d2814;
}

/* ---------- curva S ---------- */
.pace-curve > summary {
  margin: 0;
  cursor: pointer;
  list-style: none;
}

.pace-curve > summary::-webkit-details-marker {
  display: none;
}

.pace-curve > summary::after {
  content: ' ▸';
  font-size: 0.85rem;
}

.pace-curve[open] > summary::after {
  content: ' ▾';
}

.curve-sentence {
  margin: 0.45rem 0;
  font-size: 0.88rem;
  color: #4a3520;
  text-align: left;
}

.curve-chart {
  display: block;
  width: 100%;
  height: 90px;
  border-bottom: 1px solid rgba(110, 70, 30, 0.35);
  border-left: 1px solid rgba(110, 70, 30, 0.35);
  overflow: visible;
}

.curve-planned,
.curve-actual {
  fill: none;
  stroke-width: 2.5;
  vector-effect: non-scaling-stroke;
}

.curve-planned {
  stroke: #9a8a78;
  stroke-dasharray: 6 4;
}

.curve-actual {
  stroke: var(--guild-wax-blue, #20579a);
}

.curve-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 1rem;
  margin-top: 0.35rem;
  font-size: 0.78rem;
  color: #6b4f3a;
}

.curve-legend .swatch {
  display: inline-block;
  width: 16px;
  height: 0;
  margin-right: 0.3rem;
  vertical-align: middle;
  border-top: 3px solid;
}

.swatch.planned {
  border-top-style: dashed;
  border-color: #9a8a78;
}

.swatch.actual {
  border-color: var(--guild-wax-blue, #20579a);
}

.curve-range {
  margin-left: auto;
}

/* ---------- barra de trabalho ---------- */
.work-bar-label {
  display: flex;
  justify-content: space-between;
  font-size: 0.88rem;
  color: #4a3520;
}

.work-bar-label.sub {
  margin-top: 0.3rem;
  font-size: 0.8rem;
  color: #6b4f3a;
}

.work-bar {
  height: 12px;
  margin-top: 0.35rem;
  overflow: hidden;
  border-radius: 6px;
  background: linear-gradient(180deg, hsl(25, 35%, 22%), hsl(22, 40%, 30%));
  box-shadow: inset 0 2px 3px rgba(0, 0, 0, 0.45);
}

.work-bar-fill {
  height: 100%;
  border-radius: 6px;
  background: linear-gradient(180deg, hsl(48, 95%, 66%), hsl(40, 85%, 48%) 55%, hsl(34, 80%, 38%));
}

.log-session {
  margin-right: 0.4rem;
  margin-top: 0.6rem;
}

/* ---------- comparação de ritmo ---------- */
.compare-row {
  display: grid;
  grid-template-columns: 1.1fr 0.9fr 1.4fr;
  gap: 0.5rem;
  align-items: baseline;
  padding: 0.35rem 0;
  font-size: 0.9rem;
}

.compare-row + .compare-row {
  border-top: 1px dashed rgba(110, 70, 30, 0.22);
}

.compare-label small,
.compare-finish small {
  display: block;
  font-size: 0.75rem;
  color: #6b4f3a;
}

.compare-pace {
  font-weight: 700;
  color: #3d2814;
}

.compare-required {
  margin: 0.5rem 0 0;
  font-size: 0.88rem;
}

html.is-phone summary.pace-card-title {
  margin: 0;
  padding: 0.75rem 0;
}
</style>
