<template>
  <!-- Metas por Ano: o objetivo longo desdobrado numa meta mensurável por ano -->
  <v-sheet class="page-container goals-spread" elevation="0" color="transparent" @click.stop>
    <v-sheet class="page goals-page" elevation="0" color="transparent" @click.stop>
      <h3 class="page-title">🎯 Metas por Ano</h3>

      <div v-if="loading" class="goals-loading">
        <v-progress-circular indeterminate color="#8a5a2b" />
      </div>

      <p v-else-if="error" class="goals-note">{{ error }}</p>

      <template v-else-if="plan">
        <p class="goals-lead">
          Para uma meta de vários anos, cada ano precisa de um resultado concreto que dê para conferir no
          fim dele (ex.: "Passar no HSK 2"). As horas vêm das ondas planejadas e do que você registrou.
        </p>
        <div v-if="missing.length" class="goals-alert">
          <p>
            {{ missing.length === 1 ? 'O ano' : 'Os anos' }} {{ missing.join(', ') }}
            {{ missing.length === 1 ? 'ainda não tem meta' : 'ainda não têm meta' }}: escreva o que você
            quer conseguir neles, ou peça uma sugestão.
          </p>
          <v-btn
            variant="flat"
            size="small"
            class="guild-btn guild-btn--wood suggest-btn"
            prepend-icon="mdi-creation"
            :loading="suggesting"
            :disabled="suggesting"
            @click="suggest"
          >
            Sugerir metas com IA
          </v-btn>
        </div>

        <p v-if="plan.length === 0" class="goals-note">
          Planeje as ondas na página EAP (WBS) &amp; Ondas para ver o trabalho de cada ano.
        </p>

        <ol class="year-list">
          <li v-for="y in plan" :key="y.year" class="year-card" :class="`state-${y.state}`">
            <div class="year-head">
              <span class="year-number">{{ y.year }}</span>
              <span class="year-state">{{ stateLabel(y.state) }}</span>
              <span class="year-waves">{{ wavesText(y.waveNumbers) }}</span>
            </div>

            <div class="year-goal">
              <template v-if="editingYear === y.year">
                <input
                  ref="goalInput"
                  v-model="draft"
                  class="goal-input"
                  maxlength="200"
                  :aria-label="`Meta de ${y.year}`"
                  placeholder="Ex.: Passar no HSK 2"
                  @keydown.enter.prevent="saveGoal(y.year)"
                  @keydown.esc.prevent="cancelEdit"
                />
                <div class="goal-actions">
                  <button
                    type="button"
                    class="goal-btn is-primary"
                    :disabled="saving"
                    @click="saveGoal(y.year)"
                  >
                    Salvar
                  </button>
                  <button type="button" class="goal-btn" :disabled="saving" @click="cancelEdit">
                    Cancelar
                  </button>
                </div>
              </template>
              <button
                v-else
                type="button"
                class="goal-text"
                :class="{ 'is-empty': !y.goal }"
                :title="y.goal ? 'Clique para editar' : 'Clique para escrever a meta do ano'"
                @click="startEdit(y)"
              >
                {{ y.goal || '✍️ Escrever a meta deste ano' }}
              </button>
            </div>

            <div v-if="!y.goal && suggestions[y.year] && editingYear !== y.year" class="year-suggestion">
              <p><strong>Sugestão da IA:</strong> {{ suggestions[y.year] }}</p>
              <div class="goal-actions">
                <button
                  type="button"
                  class="goal-btn is-primary use-suggestion"
                  :disabled="saving"
                  @click="saveGoal(y.year, suggestions[y.year])"
                >
                  Usar
                </button>
                <button
                  type="button"
                  class="goal-btn edit-suggestion"
                  :disabled="saving"
                  @click="startEdit(y, suggestions[y.year])"
                >
                  Ajustar
                </button>
                <button
                  type="button"
                  class="goal-btn drop-suggestion"
                  :disabled="saving"
                  @click="dropSuggestion(y.year)"
                >
                  Descartar
                </button>
              </div>
            </div>

            <div class="year-hours">
              <span>{{ hoursText(y) }}</span>
              <span v-if="y.state !== 'future'" class="hours-bar">
                <span class="hours-fill" :style="{ width: `${donePct(y)}%` }"></span>
              </span>
            </div>

            <p v-if="y.packages.length" class="year-packages">
              <strong>Frentes:</strong>
              {{
                y.packages
                  .slice(0, PACKAGES_SHOWN)
                  .map((p) => `${p.name} (${formatHours(p.hours)})`)
                  .join(' · ')
              }}<template v-if="y.packages.length > PACKAGES_SHOWN">
                · +{{ y.packages.length - PACKAGES_SHOWN }}</template
              >
            </p>

            <p v-for="m in y.milestones" :key="m.date + m.label" class="year-milestone">
              🚩 {{ m.label }}: {{ formatDateBr(m.date) }}
            </p>
          </li>
        </ol>
      </template>
    </v-sheet>
  </v-sheet>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useApi } from '~/composables/api';
import { notify } from '~/composables/ui/useNotice';
import {
  PACKAGES_SHOWN,
  donePct,
  formatDateBr,
  formatHours,
  hoursText,
  missingGoals,
  stateLabel,
  wavesText,
  type YearPlan,
} from '~/features/projects/composables/useYearlyPlan';
import type { Project } from '~/models/Project';

const props = defineProps<{
  project: Project | Record<string, any> | null;
  editing?: boolean;
}>();

const loading = ref(false);
const saving = ref(false);
const error = ref('');
const plan = ref<YearPlan[] | null>(null);
const editingYear = ref<number | null>(null);
const draft = ref('');
const goalInput = ref<HTMLInputElement[] | HTMLInputElement | null>(null);
/** Sugestões da IA ainda não aceitas, por ano (nada é gravado até a pessoa escolher) */
const suggestions = ref<Record<number, string>>({});
const suggesting = ref(false);

const projectId = computed(() => {
  const p = props.project as Record<string, any> | null;
  return String(p?._id ?? p?.id ?? '');
});

const missing = computed(() => (plan.value ? missingGoals(plan.value) : []));

async function load() {
  if (!projectId.value) return;
  loading.value = true;
  error.value = '';
  try {
    const { data, error: err } = await useApi(`/projects/${projectId.value}/yearly-plan`).get();
    if (err || !Array.isArray(data)) {
      error.value = 'Não foi possível montar as metas por ano agora.';
      return;
    }
    plan.value = data as YearPlan[];
  } finally {
    loading.value = false;
  }
}

async function startEdit(y: YearPlan, text?: string) {
  editingYear.value = y.year;
  draft.value = text ?? y.goal ?? '';
  await nextTick();
  const el = Array.isArray(goalInput.value) ? goalInput.value[0] : goalInput.value;
  el?.focus?.();
}

function cancelEdit() {
  editingYear.value = null;
  draft.value = '';
}

/** Grava a meta: a sugestão aceita ou o que foi digitado */
async function saveGoal(year: number, text?: string) {
  saving.value = true;
  try {
    const goal = (text ?? draft.value).trim();
    const { data, error: err } = await useApi(`/projects/${projectId.value}/yearly-goals/${year}`).patch(
      { goal },
    );
    if (err || !Array.isArray(data)) {
      // o texto digitado continua no campo para tentar de novo
      notify('Não foi possível salvar a meta. Tente novamente.', 'error');
      return;
    }
    plan.value = data as YearPlan[];
    if (goal) dropSuggestion(year);
    cancelEdit();
  } finally {
    saving.value = false;
  }
}

function dropSuggestion(year: number) {
  const rest = { ...suggestions.value };
  delete rest[year];
  suggestions.value = rest;
}

async function suggest() {
  const id = projectId.value;
  suggesting.value = true;
  try {
    const { data, error: err } = await useApi(`/projects/${id}/yearly-goals/suggest`).post({});
    if (id !== projectId.value) return;
    if (err) {
      const message = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
      notify(typeof message === 'string' ? message : 'A IA não conseguiu sugerir metas agora.', 'error');
      return;
    }
    const list = (data as { suggestions?: Array<{ year: number; goal: string }> } | null)?.suggestions;
    suggestions.value = Object.fromEntries((list ?? []).map((s) => [s.year, s.goal]));
    if (!list?.length) notify('Nenhuma sugestão desta vez.');
  } finally {
    suggesting.value = false;
  }
}

onMounted(load);
watch(projectId, () => {
  suggestions.value = {};
  cancelEdit();
  load();
});
</script>

<style scoped>
.goals-spread {
  position: absolute;
  inset: 0;
  display: flex;
  padding: 0.5rem;
  height: auto;
  min-height: 0;
}

.goals-spread::before {
  display: none;
}

.page.goals-page {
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

.page.goals-page > * {
  flex-shrink: 0;
}

/* o livro justifica o texto das páginas; aqui abriria buracos entre as palavras */
.page.goals-page :is(p, li, span, strong, button) {
  text-align: left !important;
}

.page-title {
  margin: 0 !important;
  font-size: 1.1rem;
}

.goals-loading {
  display: grid;
  place-items: center;
  padding: 3rem 0;
}

.goals-lead,
.goals-note {
  margin: 0;
  font-size: 0.88rem;
  color: #4a3520;
}

.goals-alert {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  padding: 0.5rem 0.7rem;
  border-left: 5px solid var(--guild-wax-gold, #c9952b);
  border-radius: 6px;
  background: rgba(201, 149, 43, 0.13);
  font-size: 0.88rem;
  color: #4a3010;
}

.goals-alert p {
  flex: 1;
  min-width: 14rem;
  margin: 0;
}

.year-suggestion {
  padding: 0.45rem 0.55rem;
  border: 1px solid rgba(32, 87, 154, 0.35);
  border-radius: 6px;
  background: rgba(32, 87, 154, 0.07);
  font-size: 0.86rem;
  color: #2f1f10;
}

.year-suggestion p {
  margin: 0;
}

.year-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 0.6rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.year-card {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding: 0.65rem 0.8rem;
  border: 1px solid rgba(110, 70, 30, 0.25);
  border-top: 5px solid #d9c49b;
  border-radius: 8px;
  background: rgba(255, 252, 244, 0.92);
}

.year-card.state-current {
  border-top-color: var(--guild-wax-blue, #20579a);
  box-shadow: 0 0 0 2px rgba(32, 87, 154, 0.18);
}

.year-card.state-past {
  border-top-color: var(--guild-wax-green, #1f8a4c);
  opacity: 0.85;
}

.year-head {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
}

.year-number {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.35rem;
  color: #3d2814;
}

.year-state {
  padding: 0 0.4rem;
  border-radius: 999px;
  font-size: 0.72rem;
  background: rgba(110, 70, 30, 0.12);
  color: #5a3416;
}

.state-current .year-state {
  background: var(--guild-wax-blue, #20579a);
  color: #fff;
}

.year-waves {
  margin-left: auto;
  font-size: 0.76rem;
  color: #6b4f3a;
}

.goal-text {
  width: 100%;
  padding: 0.4rem 0.5rem;
  border: 1px dashed transparent;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.6);
  font: inherit;
  font-size: 0.98rem;
  font-weight: 600;
  color: #2f1f10;
  cursor: pointer;
}

.goal-text:hover {
  border-color: rgba(110, 70, 30, 0.4);
}

.goal-text.is-empty {
  font-weight: 400;
  font-style: italic;
  color: #8a6a4a;
  border-color: rgba(110, 70, 30, 0.35);
}

.goal-input {
  width: 100%;
  padding: 0.4rem 0.5rem;
  border: 1px solid rgba(110, 70, 30, 0.5);
  border-radius: 6px;
  background: #fff;
  font: inherit;
  font-size: 0.95rem;
}

.goal-actions {
  display: flex;
  gap: 0.4rem;
  margin-top: 0.35rem;
}

.goal-btn {
  padding: 0.2rem 0.7rem;
  border: 1px solid rgba(110, 70, 30, 0.4);
  border-radius: 6px;
  background: #fffaf0;
  font: inherit;
  font-size: 0.82rem;
  color: #5a3416;
  cursor: pointer;
}

.goal-btn.is-primary {
  border-color: #6b3e17;
  background: linear-gradient(180deg, #8a5a2b, #6b3e17);
  color: #fff8e6;
}

.year-hours {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.84rem;
  color: #3d2814;
}

.hours-bar {
  flex: 1;
  height: 7px;
  overflow: hidden;
  border-radius: 4px;
  background: #e7d9bc;
}

.hours-fill {
  display: block;
  height: 100%;
  background: var(--guild-wax-green, #1f8a4c);
}

.year-packages,
.year-milestone {
  margin: 0;
  font-size: 0.8rem;
  line-height: 1.35;
  color: #4a3520;
}

.year-milestone {
  color: var(--guild-wax-red, #a61b2b);
}
</style>
