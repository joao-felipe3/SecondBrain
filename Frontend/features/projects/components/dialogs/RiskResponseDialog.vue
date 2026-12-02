<template>
  <v-dialog :model-value="!!risk" max-width="680" scrollable @update:model-value="close">
    <v-card v-if="risk" class="resp-card">
      <v-card-title class="resp-title">O que fazer com este risco?</v-card-title>
      <v-card-text class="resp-body">
        <p class="resp-risk">{{ risk.description }}</p>
        <p v-if="risk.mitigationPlan" class="resp-note">
          <strong>Ação proposta:</strong> {{ risk.mitigationPlan }}
        </p>

        <div class="resp-options" role="radiogroup" aria-label="Resposta ao risco">
          <button
            v-for="r in RESPONSES"
            :key="r.value"
            type="button"
            role="radio"
            class="resp-option"
            :class="{ 'is-selected': selected === r.value }"
            :aria-checked="selected === r.value"
            @click="choose(r.value)"
          >
            <span class="resp-option-title">
              {{ r.icon }} {{ r.title }}
              <small v-if="risk.suggestedResponse === r.value" class="resp-suggested">sugerida</small>
            </span>
            <span class="resp-option-desc">{{ r.description }}</span>
          </button>
        </div>

        <!-- Vigiar: qual sinal acompanhar -->
        <section v-if="selected === 'watch'" class="resp-section">
          <label class="resp-label">
            Sinal a acompanhar
            <select v-model="signal.metric" class="resp-input signal-metric">
              <option v-for="m in SIGNAL_METRICS" :key="m.value" :value="m.value">
                {{ m.title }}
              </option>
            </select>
          </label>
          <div class="resp-inline">
            <label v-if="signal.metric === 'weekly_hours'" class="resp-label">
              Mínimo de horas
              <input
                v-model.number="signal.threshold"
                type="number"
                min="0.5"
                step="0.5"
                class="resp-input signal-threshold"
              />
            </label>
            <label v-if="signal.metric === 'wave_delay_days'" class="resp-label">
              Dias de atraso
              <input
                v-model.number="signal.threshold"
                type="number"
                min="1"
                class="resp-input signal-threshold"
              />
            </label>
            <label v-if="signal.metric !== 'wave_delay_days'" class="resp-label">
              {{ signal.metric === 'manual' ? 'Perguntar a cada (semanas)' : 'Semanas seguidas' }}
              <input
                v-model.number="signal.weeks"
                type="number"
                min="1"
                max="12"
                class="resp-input signal-weeks"
              />
            </label>
          </div>
          <p class="resp-note">{{ signalSentence(signal) }}</p>
          <p v-if="risk.trigger" class="resp-note">Sinal descrito pela IA: “{{ risk.trigger }}”.</p>
        </section>

        <section v-else-if="selected === 'habit'" class="resp-section">
          <label class="resp-label">
            Repetir
            <select v-model="frequency" class="resp-input habit-frequency">
              <option value="daily">Todo dia</option>
              <option value="weekly">Toda semana</option>
            </select>
          </label>
          <p class="resp-note">Cria uma tarefa recorrente no mural com a ação proposta.</p>
        </section>

        <section v-else-if="selected === 'accept'" class="resp-section">
          <label class="resp-label">
            Olhar de novo em (semanas)
            <input
              v-model.number="reviewWeeks"
              type="number"
              min="1"
              max="104"
              class="resp-input accept-weeks"
            />
          </label>
        </section>

        <!-- Ajustar o plano: redistribuir um pacote ou rever horas -->
        <section v-else-if="selected === 'plan'" class="resp-section">
          <div class="resp-tabs">
            <button
              type="button"
              class="resp-tab tab-spread"
              :class="{ 'is-selected': planKind === 'spread' }"
              @click="setPlanKind('spread')"
            >
              Espalhar um pacote
            </button>
            <button
              type="button"
              class="resp-tab tab-hours"
              :class="{ 'is-selected': planKind === 'hours' }"
              @click="setPlanKind('hours')"
            >
              Rever horas por semana
            </button>
          </div>

          <template v-if="planKind === 'spread'">
            <label class="resp-label">
              Pacote que precisa aparecer ao longo das ondas
              <select v-model="packageId" class="resp-input plan-package" @change="preview = null">
                <option value="">— escolha —</option>
                <option v-for="p in packages" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
            </label>
            <v-btn
              variant="flat"
              size="small"
              class="guild-btn guild-btn--wood preview-btn"
              :loading="busy"
              :disabled="busy || !packageId"
              @click="previewSpread"
            >
              Ver o que muda
            </v-btn>
          </template>

          <template v-else>
            <label class="resp-label">
              Horas por semana (hoje: {{ weeklyHours ?? '—' }})
              <input
                v-model.number="newHours"
                type="number"
                min="0.5"
                step="0.5"
                class="resp-input plan-hours"
                @input="preview = null"
              />
            </label>
            <v-btn
              variant="flat"
              size="small"
              class="guild-btn guild-btn--wood preview-btn"
              :loading="busy"
              :disabled="busy || !(newHours > 0)"
              @click="previewHours"
            >
              Ver o que muda
            </v-btn>
          </template>

          <ul v-if="preview" class="resp-preview">
            <li v-for="(line, i) in preview.lines" :key="i">{{ line }}</li>
          </ul>
          <label v-if="preview?.newDeadline" class="resp-check">
            <input v-model="updateDeadline" type="checkbox" class="plan-deadline" />
            Atualizar o prazo para {{ formatDateBr(preview.newDeadline) }}
          </label>
          <p v-if="preview?.apply" class="resp-note">
            Ao aplicar, o app registra este risco como “Ajustar o plano”.
          </p>
        </section>

        <p v-if="error" class="resp-error">{{ error }}</p>
      </v-card-text>

      <v-card-actions class="resp-actions">
        <v-btn variant="flat" class="guild-btn guild-btn--ink" :disabled="busy" @click="close">
          Fechar
        </v-btn>
        <v-btn
          variant="flat"
          class="guild-btn guild-btn--gold confirm-btn"
          :loading="busy"
          :disabled="busy || !canConfirm"
          @click="confirm"
        >
          {{ confirmLabel }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useApi } from '~/composables/api';
import {
  RESPONSES,
  SIGNAL_METRICS,
  signalSentence,
  type Risk,
  type RiskResponse,
  type RiskSignal,
} from '~/features/projects/composables/useRisks';
import {
  spreadPreviewLines,
  type SpreadSummary,
} from '~/features/projects/composables/useJourneyBalance';
import { formatDateBr } from '~/features/projects/composables/usePace';

const props = defineProps<{
  projectId: string;
  /** null = fechado */
  risk: Risk | null;
  packages: Array<{ id: string; name: string }>;
  weeklyHours: number | null;
}>();

const emit = defineEmits<{ close: []; done: [message: string] }>();

interface PlanPreview {
  lines: string[];
  apply: boolean;
  newDeadline?: string | null;
}

const selected = ref<RiskResponse | null>(null);
const signal = reactive<RiskSignal>({ metric: 'manual', threshold: 0, weeks: 2 });
const frequency = ref<'daily' | 'weekly'>('weekly');
const reviewWeeks = ref(12);
const planKind = ref<'spread' | 'hours'>('spread');
const packageId = ref('');
const newHours = ref(0);
const updateDeadline = ref(true);
const preview = ref<PlanPreview | null>(null);
const busy = ref(false);
const error = ref('');

const base = () => `/projects/${props.projectId}`;

const canConfirm = computed(() => {
  if (!selected.value) return false;
  if (selected.value === 'plan') return !!preview.value?.apply;
  return true;
});

const confirmLabel = computed(() => {
  switch (selected.value) {
    case 'watch':
      return 'Começar a vigiar';
    case 'habit':
      return 'Criar hábito';
    case 'once':
      return 'Criar tarefa';
    case 'plan':
      return 'Aplicar no plano';
    case 'accept':
      return 'Aceitar risco';
    default:
      return 'Escolha uma opção';
  }
});

function choose(value: RiskResponse) {
  selected.value = value;
  preview.value = null;
  error.value = '';
}

function setPlanKind(kind: 'spread' | 'hours') {
  planKind.value = kind;
  preview.value = null;
  error.value = '';
}

async function previewSpread() {
  busy.value = true;
  error.value = '';
  try {
    const { data, error: err } = await useApi(`${base()}/waves/spread`).post({
      packageIds: [packageId.value],
      apply: false,
    });
    if (err || !data) {
      error.value = 'Não foi possível calcular a prévia.';
      return;
    }
    const summary = data as SpreadSummary;
    preview.value = { lines: spreadPreviewLines(summary), apply: summary.changed };
  } finally {
    busy.value = false;
  }
}

interface HoursReview {
  currentWeekly: number;
  newWeekly: number;
  deadline: string | null;
  newFinish: string | null;
  newDeadline: string | null;
}

async function previewHours() {
  busy.value = true;
  error.value = '';
  try {
    const { data, error: err } = await useApi(`${base()}/weekly-hours`).post({
      weeklyHours: newHours.value,
    });
    if (err || !data) {
      error.value = 'Não foi possível calcular a prévia.';
      return;
    }
    const r = data as HoursReview;
    const lines = [
      `De ${r.currentWeekly}h para ${r.newWeekly}h por semana.`,
      `Você terminaria em ${formatDateBr(r.newFinish)} (prazo atual: ${formatDateBr(r.deadline)}).`,
      'As datas das ondas só mudam se você usar “Replanejar ondas”.',
    ];
    preview.value = { lines, apply: true, newDeadline: r.newDeadline };
    updateDeadline.value = !!r.newDeadline;
  } finally {
    busy.value = false;
  }
}

async function applyPlan(): Promise<boolean> {
  if (planKind.value === 'spread') {
    const { data, error: err } = await useApi(`${base()}/waves/spread`).post({
      packageIds: [packageId.value],
      apply: true,
    });
    return !err && !!data;
  }
  const { data, error: err } = await useApi(`${base()}/weekly-hours`).post({
    weeklyHours: newHours.value,
    updateDeadline: updateDeadline.value,
    apply: true,
  });
  return !err && !!data;
}

async function confirm() {
  if (!props.risk || !selected.value) return;
  busy.value = true;
  error.value = '';
  try {
    if (selected.value === 'plan' && !(await applyPlan())) {
      error.value = 'Não foi possível aplicar o ajuste no plano.';
      return;
    }
    const body: Record<string, unknown> = { response: selected.value };
    if (selected.value === 'watch') body.signal = { ...signal };
    if (selected.value === 'habit') body.frequency = frequency.value;
    if (selected.value === 'accept') body.reviewWeeks = reviewWeeks.value;
    const { error: err } = await useApi(`${base()}/risks/${props.risk._id}/respond`).post(body);
    if (err) {
      error.value = 'Não foi possível salvar a resposta.';
      return;
    }
    emit('done', doneMessage(selected.value));
  } finally {
    busy.value = false;
  }
}

function doneMessage(response: RiskResponse): string {
  switch (response) {
    case 'watch':
      return 'Vigiando o sinal. Você será avisado quando ele aparecer.';
    case 'habit':
      return 'Hábito criado. Ele já aparece no mural.';
    case 'once':
      return 'Tarefa criada na onda atual.';
    case 'plan':
      return 'Plano ajustado.';
    default:
      return 'Risco aceito.';
  }
}

function close() {
  emit('close');
}

watch(
  () => props.risk,
  (risk) => {
    selected.value = risk?.response ?? risk?.suggestedResponse ?? null;
    Object.assign(signal, risk?.signal ?? { metric: 'manual', threshold: 0, weeks: 2 });
    frequency.value = 'weekly';
    reviewWeeks.value = 12;
    planKind.value = 'spread';
    packageId.value = '';
    newHours.value = props.weeklyHours ?? 4;
    preview.value = null;
    error.value = '';
    busy.value = false;
  },
  { immediate: true },
);
</script>

<style scoped>
.resp-card {
  background: hsl(38, 45%, 92%);
  color: #3d2814;
}

.resp-title {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.1rem;
  color: #5a3416;
}

.resp-body {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  text-align: left;
}

.resp-risk {
  margin: 0;
  padding: 0.5rem 0.7rem;
  border-left: 5px solid var(--guild-wax-gold, #c9952b);
  border-radius: 6px;
  background: rgba(201, 149, 43, 0.14);
  font-size: 0.92rem;
}

.resp-note {
  margin: 0;
  font-size: 0.84rem;
  color: #5f4530;
}

.resp-options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 0.45rem;
}

.resp-option {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.5rem 0.65rem;
  border: 1px solid rgba(110, 70, 30, 0.35);
  border-radius: 8px;
  background: #fffaf0;
  font: inherit;
  text-align: left;
  color: inherit;
  cursor: pointer;
}

.resp-option.is-selected {
  border-color: #6b3e17;
  box-shadow: 0 0 0 2px #c9952b;
}

.resp-option-title {
  font-weight: 600;
  font-size: 0.9rem;
}

.resp-suggested {
  margin-left: 0.25rem;
  padding: 0 0.35rem;
  border-radius: 999px;
  font-size: 0.68rem;
  background: rgba(32, 87, 154, 0.14);
  color: #20579a;
}

.resp-option-desc {
  font-size: 0.76rem;
  color: #6b4f3a;
}

.resp-section {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.6rem 0.7rem;
  border: 1px solid rgba(110, 70, 30, 0.25);
  border-radius: 8px;
  background: rgba(255, 252, 244, 0.8);
}

.resp-label {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  font-size: 0.82rem;
  color: #5a3416;
}

.resp-input {
  padding: 0.3rem 0.45rem;
  border: 1px solid rgba(110, 70, 30, 0.4);
  border-radius: 6px;
  background: #fffaf0;
  font: inherit;
  font-size: 0.85rem;
  color: #2f1f10;
}

.resp-inline {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
}

.resp-tabs {
  display: flex;
  gap: 0.4rem;
}

.resp-tab {
  padding: 0.25rem 0.7rem;
  border: 1px solid rgba(110, 70, 30, 0.4);
  border-radius: 999px;
  background: #fffaf0;
  font: inherit;
  font-size: 0.82rem;
  color: #5a3416;
  cursor: pointer;
}

.resp-tab.is-selected {
  background: linear-gradient(180deg, #8a5a2b, #6b3e17);
  color: #fff8e6;
}

.preview-btn {
  align-self: flex-start;
}

.resp-preview {
  margin: 0;
  padding-left: 1.1rem;
  font-size: 0.86rem;
}

.resp-check {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.85rem;
}

.resp-error {
  margin: 0;
  font-size: 0.86rem;
  color: var(--guild-wax-red, #a61b2b);
}

.resp-actions {
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
}
</style>
