<template>
  <!-- Capa do livro. Lendo: "como estou hoje" (onde estou × o que pede atenção).
       Editando (ou criando): os dados do projeto -->
  <v-sheet class="page-container cover-spread" elevation="0" color="transparent">
    <!-- LEFT PAGE -->
    <v-sheet class="page cover-page" elevation="0" color="transparent">
      <template v-if="editing">
        <h3 class="page-title">📜 Dados do projeto</h3>
        <label class="field">
          <span>Nome do projeto *</span>
          <input
            type="text"
            class="field-input edit-name"
            :value="local.name"
            placeholder="Ex.: Aprender chinês"
            @input="emitField('name', inputValue($event))"
          />
        </label>
        <label class="field">
          <span>Descrição</span>
          <textarea
            class="field-input edit-description"
            rows="3"
            :value="local.description"
            placeholder="O que é este projeto e por que ele importa"
            @input="emitField('description', inputValue($event))"
          />
        </label>
        <div class="field-row">
          <label class="field">
            <span>Prazo</span>
            <input
              type="date"
              class="field-input edit-deadline"
              :value="dateInput(local.deadline)"
              @input="emitField('deadline', inputValue($event))"
            />
          </label>
          <label class="field">
            <span>Situação</span>
            <select
              class="field-input edit-status"
              :value="local.status"
              @change="emitField('status', inputValue($event))"
            >
              <option v-for="s in STATUS" :key="s.value" :value="s.value">{{ s.title }}</option>
            </select>
          </label>
          <label class="field">
            <span>Cor do livro</span>
            <input
              type="color"
              class="field-input edit-color"
              :value="local.color || '#8b4513'"
              @input="emitField('color', inputValue($event))"
            />
          </label>
        </div>
        <label class="field">
          <span>Área da vida</span>
          <select
            class="field-input edit-area"
            :value="areaName(areas, local.areaId) ? local.areaId : ''"
            @change="emitField('areaId', inputValue($event) || null)"
          >
            <option value="">Sem área</option>
            <option v-for="area in areas" :key="area.id" :value="area.id">{{ area.name }}</option>
          </select>
        </label>
        <label class="field">
          <span>Tipo de trabalho das tarefas</span>
          <select
            class="field-input edit-work-type"
            :value="local.workType || ''"
            @change="emitField('workType', inputValue($event) || null)"
          >
            <option value="">Sem tipo</option>
            <option v-for="type in WORK_TYPES" :key="type.value" :value="type.value">
              {{ type.title }}
            </option>
          </select>
        </label>
        <label class="field">
          <span>Repositório GitHub (opcional — projetos técnicos)</span>
          <input
            type="text"
            class="field-input edit-github-repo"
            :value="local.githubRepo || ''"
            placeholder="owner/repo"
            @input="emitField('githubRepo', inputValue($event))"
          />
        </label>
        <label class="field">
          <span>Modo narrativo dos Marcos</span>
          <select
            class="field-input edit-narrative-mode"
            :value="local.narrativeMode || 'journey'"
            @change="emitField('narrativeMode', inputValue($event))"
          >
            <option value="journey">Jornada (4 Atos)</option>
            <option value="training-arc">Arco de Treino (3 Atos)</option>
          </select>
        </label>
      </template>

      <template v-else-if="project">
        <h3 class="page-title">{{ project.name }}</h3>
        <p v-if="project.description" class="cover-description">{{ project.description }}</p>
        <p class="cover-meta">
          <span class="cover-chip">{{ statusTitle }}</span>
          <span class="cover-chip"
            >Prazo {{ formatDateBr(forecast?.deadline ?? project.deadline) }}</span
          >
          <span v-if="areaName(areas, project.areaId)" class="cover-chip">{{
            areaName(areas, project.areaId)
          }}</span>
          <span v-if="project.workType" class="cover-chip">{{ workTypeTitle(project.workType) }}</span>
        </p>

        <div v-if="loading" class="cover-loading">
          <v-progress-circular indeterminate color="primary" size="28" />
        </div>

        <template v-else-if="forecast">
          <section class="cover-verdict" :class="`is-${forecast.status}`">
            <v-icon size="28">{{ meta.icon }}</v-icon>
            <div>
              <div class="verdict-label">{{ meta.label }}</div>
              <p class="verdict-text">{{ forecastSentence(forecast) }}</p>
            </div>
            <ol v-if="isPhone && timeline.length" class="verdict-line">
              <li v-for="stop in timeline" :key="stop.label" :class="`is-${stop.tone}`">
                <b>{{ stop.label }}</b>
                <span>{{ stop.date }}</span>
              </li>
            </ol>
          </section>

          <section class="cover-card">
            <div class="work-label">
              <span>Trabalho feito</span>
              <strong class="work-value"
                >{{ hoursText(forecast.doneHours) }} de {{ hoursText(forecast.totalHours) }} ({{
                  donePct
                }}%)</strong
              >
            </div>
            <span v-if="isPhone" class="work-track" aria-hidden="true">
              <span :class="{ 'has-gem': donePct > 0 }" :style="{ width: `${donePct}%` }" />
            </span>
            <ProjectLandmarks
              :project-id="project._id"
              :narrative-mode="project.narrativeMode"
              :done-pct="donePct"
            />
            <p v-if="waveText" class="cover-note">{{ waveText }}</p>
            <button
              v-if="project.status === 'completed' || donePct >= 100"
              type="button"
              class="cover-ending-btn"
              :disabled="endingSealed"
              @click="endingDialogOpen = true"
            >
              {{ endingSealed ? '🏆 Desfecho Selado no Salão' : '🏆 Escolha Narrativa do Desfecho' }}
            </button>
            <ProjectEndingDialog
              v-model="endingDialogOpen"
              :project-id="projectId"
              :project-name="project.name ?? ''"
              @saved="endingSealed = true"
            />
          </section>

          <section v-if="steps.length" class="cover-card">
            <h4 class="cover-card-title"><BookGlyph text="✅ Faça agora" /></h4>
            <ol class="cover-steps">
              <li v-for="step in steps" :key="step.id">
                <span>{{ step.name }}</span>
                <small>{{ hoursText(step.hours) }}</small>
              </li>
            </ol>
          </section>

          <div class="cover-actions">
            <v-btn
              variant="flat"
              size="small"
              class="guild-btn guild-btn--gold log-session"
              prepend-icon="mdi-timer-plus-outline"
              @click="logging = true"
            >
              Registrar sessão
            </v-btn>
            <v-btn
              variant="flat"
              size="small"
              class="guild-btn guild-btn--wood go-pace"
              @click="emit('go-to', 'caminho-critico')"
            >
              Ritmo & Prazo
            </v-btn>
          </div>
        </template>

        <p v-else class="cover-note">
          {{ projectId ? 'Não foi possível calcular a situação do projeto agora.' : '' }}
        </p>

        <StudyProjectPanel
          v-if="projectId"
          :project-id="projectId"
          :active="active"
          @changed="studyChanged"
        />

        <ProjectCyclePanel v-if="projectId" :project-id="projectId" @changed="emit('project-changed')" />
      </template>
    </v-sheet>

    <!-- RIGHT PAGE -->
    <v-sheet class="page cover-page" elevation="0" color="transparent">
      <template v-if="editing">
        <GoalsSection
          :project="project"
          editing
          :short-term-goal="local.shortTermGoal"
          :mid-term-goal="local.midTermGoal"
          :long-term-goal="local.longTermGoal"
          @update:short-term-goal="emitField('shortTermGoal', $event)"
          @update:mid-term-goal="emitField('midTermGoal', $event)"
          @update:long-term-goal="emitField('longTermGoal', $event)"
        />
      </template>

      <template v-else-if="project">
        <h3 class="page-title">🔔 Pede sua atenção</h3>

        <ul v-if="attention.length" class="attention-list">
          <li v-for="item in attention" :key="item.id" class="attention" :class="`is-${item.tone}`">
            <span class="attention-icon" aria-hidden="true">{{ item.icon }}</span>
            <p class="attention-text">{{ item.text }}</p>
            <button
              type="button"
              class="attention-action"
              @click="emit('go-to', item.chapter, item.half)"
            >
              {{ item.action }} →
            </button>
          </li>
        </ul>
        <p v-else-if="!loading && forecast" class="cover-calm">
          Nada pedindo atenção agora. É só seguir os próximos passos.
        </p>

        <!-- no celular, elas ficam no índice do tomo -->
        <LinkedNotes v-if="projectId && !isPhone" kind="project" :id="projectId" />

        <details v-if="hasGoals" class="cover-goals">
          <summary>🖋️ Objetivos que você escreveu (a IA usa no planejamento)</summary>
          <GoalsSection
            :project="project"
            :editing="false"
            :short-term-goal="local.shortTermGoal"
            :mid-term-goal="local.midTermGoal"
            :long-term-goal="local.longTermGoal"
          />
        </details>
      </template>
    </v-sheet>

    <StudySessionDialog v-if="projectId" v-model="logging" :project-id="projectId" />
  </v-sheet>
</template>

<script setup lang="ts">
import type { PropType } from 'vue';
import { computed, reactive, ref, watch } from 'vue';
import BookGlyph from '~/features/projects/components/BookGlyph.vue';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import { todayKey } from '~/composables/utils/dayKeys';
import ProjectLandmarks from '~/features/projects/components/ProjectLandmarks.vue';
import ProjectEndingDialog from '~/features/projects/components/ProjectEndingDialog.vue';
const endingDialogOpen = ref(false);
const endingSealed = ref(false);
const autoEndingPrompted = ref(false);
import { useApi } from '~/composables/api';
import { WORK_TYPES, workTypeTitle } from '~/composables/utils/workType';
import { areaName } from '~/composables/utils/lifeAreas';
import { useLifeAreas } from '~/composables/useLifeAreas';
import { getUserId } from '~/composables/utils/userId';
import LinkedNotes from '~/features/notes/components/LinkedNotes.vue';
import GoalsSection from '~/features/projects/components/sections/GoalsSection.vue';
import ProjectCyclePanel from '~/features/projects/components/ProjectCyclePanel.vue';
import StudyProjectPanel from '~/features/academy/components/StudyProjectPanel.vue';
import StudySessionDialog from '~/features/projects/components/dialogs/StudySessionDialog.vue';
import {
  currentWaveText,
  forecastSentence,
  formatDateBr,
  statusMeta,
  type NextSteps,
  type PaceForecast,
} from '~/features/projects/composables/usePace';
import type { RiskBoard } from '~/features/projects/composables/useRisks';
import type { JourneyBalance } from '~/features/projects/composables/useJourneyBalance';
import { buildAttention, type ChapterId } from '~/features/projects/composables/useProjectToday';
import type { Project } from '~/models/Project';
import { projectDataVersion, touchProjectData } from '~/features/projects/composables/useStudySession';

const NEXT_STEPS_SHOWN = 3;
const STATUS = [
  { value: 'pending', title: 'Pendente' },
  { value: 'in-progress', title: 'Em andamento' },
  { value: 'completed', title: 'Concluído' },
  { value: 'archived', title: 'Arquivado' },
];
const FIELDS = [
  'name',
  'description',
  'deadline',
  'color',
  'status',
  'workType',
  'areaId',
  'githubRepo',
  'narrativeMode',
  'shortTermGoal',
  'midTermGoal',
  'longTermGoal',
] as const;

const props = defineProps({
  project: { type: Object as PropType<Partial<Project> | null>, default: null },
  editing: { type: Boolean, default: false },
  /** A página está visível (no livro de edição todas ficam montadas) */
  active: { type: Boolean, default: true },
});

const emit = defineEmits<{
  'update-field': [field: string, value: unknown];
  'go-to': [chapter: ChapterId, half?: number];
  /** encerrar ou reabrir o ciclo mudou a situação do projeto (P-05) */
  'project-changed': [];
}>();

const { areas, ensure: ensureAreas } = useLifeAreas();
void ensureAreas();

const { isPhone } = usePhoneLayout();
const local = reactive<Partial<Project>>({});

watch(
  () => [props.project, props.editing] as const,
  ([project]) => {
    if (!project) return;
    for (const field of FIELDS) Object.assign(local, { [field]: project[field] });
  },
  { immediate: true },
);

function emitField(field: string, value: unknown) {
  Object.assign(local, { [field]: value });
  emit('update-field', field, value);
}

/** ligar ou soltar a trilha muda o tipo de trabalho e a previsão */
function studyChanged() {
  emit('project-changed');
  touchProjectData();
}

const inputValue = (event: Event) => (event.target as HTMLInputElement).value;
const dateInput = (value: unknown) => String(value ?? '').slice(0, 10);

const projectId = computed(() => String(props.project?._id ?? props.project?.id ?? ''));
const statusTitle = computed(
  () => STATUS.find((s) => s.value === props.project?.status)?.title ?? 'Pendente',
);
const hasGoals = computed(() =>
  [local.shortTermGoal, local.midTermGoal, local.longTermGoal].some((g) => String(g || '').trim()),
);

// ---------- como estou hoje ----------
const loading = ref(false);
const logging = ref(false);
const forecast = ref<PaceForecast | null>(null);
const nextSteps = ref<NextSteps | null>(null);
const board = ref<RiskBoard | null>(null);
const balance = ref<JourneyBalance | null>(null);
/** id do projeto cujas estatísticas gravadas (usadas na lista) já foram recalculadas */
let refreshedStats = '';
let loadSequence = 0;

const meta = computed(() => statusMeta(forecast.value?.status ?? 'no_plan'));
const waveText = computed(() => (forecast.value ? currentWaveText(forecast.value) : ''));
const donePct = computed(() => {
  const f = forecast.value;
  return f && f.totalHours > 0 ? Math.min(100, Math.round((f.doneHours / f.totalHours) * 100)) : 0;
});

watch(
  () => [props.project?.status, donePct.value] as const,
  ([status, pct], prev) => {
    const isNowDone = status === 'completed' || pct >= 100;
    const wasDone = prev ? prev[0] === 'completed' || prev[1] >= 100 : false;
    if (isNowDone && !wasDone && !endingSealed.value && !autoEndingPrompted.value) {
      autoEndingPrompted.value = true;
      endingDialogOpen.value = true;
    }
  },
);
const shortDate = (value: string) => `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(2, 4)}`;
/** Hoje, o prazo e quando o trabalho acaba, na ordem das datas */
const timeline = computed(() => {
  const f = forecast.value;
  const actual = f?.finishAtActualPace;
  const finish = actual ?? f?.finishAtPlannedPace;
  if (!f?.deadline || !finish) return [];
  return [
    { label: 'hoje', day: todayKey() as string, tone: 'today' },
    { label: 'prazo', day: f.deadline, tone: 'deadline' },
    { label: actual ? 'no seu ritmo' : 'no planejado', day: finish, tone: 'finish' },
  ]
    .map((stop) => ({ ...stop, day: stop.day.slice(0, 10) }))
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((stop) => ({ ...stop, date: shortDate(stop.day) }));
});
const steps = computed(() => nextSteps.value?.ready.slice(0, NEXT_STEPS_SHOWN) ?? []);
const attention = computed(() => {
  if (loading.value) return [];
  const smart = props.project?.smartObjective;
  return buildAttention({
    hasSmart: Boolean(smart?.summary?.trim() || smart?.specific?.trim()),
    forecast: forecast.value,
    nextSteps: nextSteps.value,
    board: board.value,
    balance: balance.value,
  });
});

const hoursText = (h: number) => `${Number.isInteger(h) ? h : h.toFixed(1).replace('.', ',')}h`;

function clear() {
  forecast.value = null;
  nextSteps.value = null;
  board.value = null;
  balance.value = null;
  endingSealed.value = false;
  autoEndingPrompted.value = false;
}

async function load() {
  const id = projectId.value;
  if (!id || props.editing) return;
  const sequence = ++loadSequence;
  // numa recarga, os números antigos ficam na tela até chegarem os novos
  loading.value = !forecast.value;
  const base = `/projects/${id}`;
  const [pace, risks, matrix, chronicles] = await Promise.all([
    useApi(`${base}/pace`).get(),
    useApi(`${base}/risks/board`).get(),
    useApi(`${base}/rtm-matrix`).get(),
    useApi(
      `/chronicles/${encodeURIComponent(getUserId())}?kind=epilogue&projectId=${encodeURIComponent(id)}&limit=5`,
    )
      .get()
      .catch(() => null),
  ]);
  if (sequence !== loadSequence) return;
  const overview = pace.data as { forecast?: PaceForecast; nextSteps?: NextSteps } | null;
  forecast.value = overview?.forecast ?? null;
  nextSteps.value = overview?.nextSteps ?? null;
  const riskData = risks.data as RiskBoard | null;
  board.value = Array.isArray(riskData?.items) ? riskData : null;
  const journey = (matrix.data as { balance?: JourneyBalance } | null)?.balance;
  balance.value = journey ?? null;
  const chronicleEntries =
    (chronicles?.data as { entries?: Array<{ kind?: string; projectId?: string }> } | null)?.entries ??
    [];
  endingSealed.value = chronicleEntries.some(
    (entry) => entry.kind === 'epilogue' && String(entry.projectId ?? '') === id,
  );
  loading.value = false;

  // projetos antigos guardam um progresso medido só pelas tarefas existentes: corrige ao abrir
  if (refreshedStats !== id) {
    refreshedStats = id;
    await useApi(`${base}/recalculate-stats`).post({});
  }
}

watch(
  projectId,
  () => {
    loadSequence++;
    clear();
    load();
  },
  { immediate: true },
);
watch(projectDataVersion, load);
watch(
  () => [props.active, props.editing] as const,
  ([active, editing]) => {
    if (active && !editing) load();
  },
);
</script>

<style scoped>
/* Duas folhas presas à altura do livro, conteúdo empilhado do topo */
.cover-spread {
  position: absolute;
  inset: 0;
  display: flex;
  gap: 1rem;
  height: auto;
  min-height: 0;
  padding: 0.5rem;
}

/* o livro justifica o texto das páginas; aqui abriria buracos entre as palavras */
.cover-spread :is(p, span, li, summary, div) {
  text-align: left !important;
}

.cover-spread .cover-loading {
  display: grid;
  place-items: center;
  padding: 1.5rem 0;
}

.page.cover-page {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  height: 100%;
  min-height: 0;
  padding: 0.8rem 0.9rem;
  overflow-y: auto;
  overflow-x: hidden;
  background: rgba(255, 255, 255, 0.9);
  border-radius: 8px;
  box-sizing: border-box;
}

/* nada estica nem encolhe (os campos do Vuetify cresciam e espalhavam o formulário) */
.page.cover-page > * {
  flex: 0 0 auto;
}

.page-title {
  margin-bottom: 0 !important;
}

.cover-description {
  margin: 0;
  font-size: 0.92rem;
  line-height: 1.45;
  color: #4a3520;
}

.cover-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: 0;
}

.cover-chip {
  padding: 0.1rem 0.6rem;
  border: 1px solid rgba(110, 70, 30, 0.35);
  border-radius: 999px;
  font-size: 0.78rem;
  color: #5a3416;
}

.cover-verdict {
  display: flex;
  align-items: flex-start;
  gap: 0.7rem;
  padding: 0.7rem 0.9rem;
  border-left: 6px solid #64748b;
  border-radius: 8px;
  background: rgba(100, 116, 139, 0.1);
}

.cover-verdict.is-on_track {
  border-left-color: var(--guild-wax-green, #1f8a4c);
  background: rgba(31, 138, 76, 0.1);
}

.cover-verdict.is-tight {
  border-left-color: var(--guild-wax-gold, #c9952b);
  background: rgba(201, 149, 43, 0.14);
}

.cover-verdict.is-late {
  border-left-color: var(--guild-wax-red, #a61b2b);
  background: rgba(166, 27, 43, 0.1);
}

.verdict-label {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.15rem;
  color: #3d2814;
}

.verdict-text {
  margin: 0.1rem 0 0;
  font-size: 0.88rem;
  color: #3d2814;
}

.cover-verdict:has(.verdict-line) {
  flex-wrap: wrap;
}

.cover-verdict:has(.verdict-line) > div {
  flex: 1 1 0;
  min-width: 0;
}

.verdict-line {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  width: 100%;
  margin: 2px 0 0;
  padding: 0;
  list-style: none;
}

.verdict-line::before {
  content: '';
  position: absolute;
  top: 6px;
  right: 16%;
  left: 16%;
  border-top: 2px dashed #9a6a2488;
}

.verdict-line li {
  --dot: #1f67b1;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  font-size: 0.66rem;
  line-height: 1.35;
  text-align: center;
}

.verdict-line li::before {
  content: '';
  width: 12px;
  height: 12px;
  margin-bottom: 3px;
  border-radius: 50%;
  background: var(--dot);
  box-shadow:
    0 0 0 2px #fff6dc,
    0 0 0 3px #9a6a24;
}

.verdict-line li.is-deadline {
  --dot: #a5281a;
}

.verdict-line li.is-finish {
  --dot: #8a5a12;
}

.work-track {
  display: block;
  height: 11px;
  margin: 6px 0 8px;
  border: 1.5px solid #a67e48;
  border-radius: 999px;
  background: #4a2e18;
}

.work-track > span {
  position: relative;
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #287f4f, #4cae77);
}

.work-track > span.has-gem::after {
  content: '';
  position: absolute;
  top: 50%;
  right: -6px;
  width: 10px;
  height: 10px;
  border: 1px solid #4a2c0c;
  background: radial-gradient(circle at 35% 35%, #fff0c2, #d29a3c 65%, #7a5016);
  box-shadow: 0 0 7px #ffd27acc;
  transform: translateY(-50%) rotate(45deg);
}

.cover-card {
  padding: 0.65rem 0.85rem;
  border: 1px solid rgba(110, 70, 30, 0.25);
  border-radius: 8px;
  background: rgba(255, 252, 244, 0.85);
}

.cover-card-title {
  margin: 0 0 0.35rem;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.98rem;
  font-weight: 400;
  color: #5a3416;
}

.work-label {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.25rem 0.75rem;
  font-size: 0.88rem;
  color: #4a3520;
}

.work-bar {
  height: 12px;
  margin-top: 0.35rem;
  overflow: hidden;
  border-radius: 6px;
  background: linear-gradient(180deg, hsl(25, 35%, 22%), hsl(22, 40%, 30%));
  box-shadow: inset 0 2px 3px rgba(0, 0, 0, 0.45);
}

.work-fill {
  height: 100%;
  border-radius: 6px;
  background: linear-gradient(180deg, hsl(48, 95%, 66%), hsl(40, 85%, 48%) 55%, hsl(34, 80%, 38%));
}

.cover-note {
  margin: 0.35rem 0 0;
  font-size: 0.8rem;
  color: #6b4f3a;
}

.cover-steps {
  margin: 0;
  padding-left: 1.2rem;
  font-size: 0.9rem;
}

.cover-steps li + li {
  margin-top: 0.2rem;
}

.cover-steps small {
  margin-left: 0.4rem;
  color: #6b4f3a;
}

.cover-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.attention-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.attention {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.15rem 0.55rem;
  padding: 0.55rem 0.75rem;
  border: 1px solid rgba(110, 70, 30, 0.25);
  border-left: 6px solid var(--guild-wax-blue, #20579a);
  border-radius: 8px;
  background: rgba(255, 252, 244, 0.92);
}

.attention.is-alert {
  border-left-color: var(--guild-wax-red, #a61b2b);
}

.attention.is-warn {
  border-left-color: var(--guild-wax-gold, #c9952b);
}

.attention-text {
  margin: 0;
  font-size: 0.86rem;
  line-height: 1.35;
  color: #2f1f10;
}

.attention-action {
  grid-column: 2;
  justify-self: start;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  font-size: 0.8rem;
  font-weight: 700;
  color: #7a4a16;
  cursor: pointer;
}

.attention-action:hover,
.attention-action:focus-visible {
  text-decoration: underline;
}

.cover-calm {
  margin: 0;
  font-size: 0.92rem;
  color: #2f5a3a;
}

.cover-goals summary {
  cursor: pointer;
  font-size: 0.86rem;
  color: #5a3416;
}

.field-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  font-size: 0.8rem;
  font-weight: 600;
  color: #5a3416;
}

.field-input {
  min-height: 2.1rem;
  padding: 0.25rem 0.5rem;
  border: 1px solid rgba(110, 70, 30, 0.4);
  border-radius: 6px;
  background: #fffaf0;
  font: inherit;
  font-weight: 400;
  font-size: 0.86rem;
}

.edit-description {
  resize: vertical;
}

.edit-color {
  width: 4rem;
  padding: 0.15rem;
}
</style>
