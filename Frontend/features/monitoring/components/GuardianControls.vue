<template>
  <section class="guardian-controls" aria-label="Quando e o que o Guardião observa">
    <div class="guardian-row">
      <strong>{{ isPaused ? 'Pausado' : 'Observando' }}</strong>
      <button type="button" :disabled="busy" @click="attempt(() => togglePause(!isPaused))">
        {{ isPaused ? 'Voltar a observar' : 'Pausar' }}
      </button>
    </div>

    <p class="guardian-hint">
      Com um contrato de foco valendo, pausar por mais de 1 minuto fica registrado como quebra, e
      mudanças nas listas só valem quando ele acabar.
    </p>

    <label class="guardian-field">
      <span>Quando pode intervir</span>
      <select :value="schedule.mode" @change="changeMode">
        <option value="routine">No trabalho e nas aulas da minha rotina</option>
        <option value="custom">Num horário que eu escolho</option>
        <option value="always">A qualquer hora</option>
      </select>
    </label>
    <div v-if="schedule.mode === 'custom'" class="guardian-custom">
      <div class="guardian-days" role="group" aria-label="Dias">
        <button
          v-for="(day, index) in DAYS"
          :key="day"
          type="button"
          :aria-label="day"
          :aria-pressed="schedule.daysOfWeek.includes(index)"
          @click="toggleDay(index)"
        >
          {{ day.slice(0, 3) }}
        </button>
      </div>
      <label>
        das
        <input
          type="time"
          :value="toTime(schedule.startMinute)"
          @change="changeTime('startMinute', $event)"
        />
      </label>
      <label>
        às
        <input
          type="time"
          :value="toTime(schedule.endMinute)"
          @change="changeTime('endMinute', $event)"
        />
      </label>
    </div>
    <p class="guardian-hint">{{ HINTS[schedule.mode] }}</p>

    <div>
      <strong>Nunca é distração</strong>
      <p class="guardian-hint">
        Sites, apps e palavras do título que o Guardião ignora, mesmo que estejam nas listas abaixo.
      </p>
      <ul v-if="allowed.length" class="guardian-allowed">
        <li v-for="rule in allowed" :key="rule._id">
          <span :title="TYPES[rule.matchType]">{{ rule.pattern }}</span>
          <button
            type="button"
            :aria-label="`Tirar ${rule.pattern}`"
            @click="attempt(() => removePrivacyRule(rule._id))"
          >
            ✕
          </button>
        </li>
      </ul>
      <form class="guardian-add" @submit.prevent="add">
        <select v-model="matchType" aria-label="Tipo">
          <option v-for="(label, type) in TYPES" :key="type" :value="type">{{ label }}</option>
        </select>
        <input
          v-model="pattern"
          type="text"
          maxlength="120"
          placeholder="ex.: classroom.google.com"
          aria-label="O que nunca é distração"
        />
        <button type="submit" :disabled="busy || !pattern.trim()">Adicionar</button>
      </form>
    </div>
    <p v-if="error" class="guardian-error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { toApiError } from '~/composables/api/http';
import {
  useMonitoring,
  type GuardianSchedule,
  type PrivacyMatchType,
} from '~/composables/useMonitoring';

const props = defineProps<{ schedule: GuardianSchedule }>();
const emit = defineEmits<{ change: [schedule: GuardianSchedule] }>();

const DAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const TYPES: Record<PrivacyMatchType, string> = {
  domain: 'Site',
  app: 'Aplicativo',
  keyword: 'Palavra',
};
const HINTS: Record<GuardianSchedule['mode'], string> = {
  routine:
    'Sem blocos de trabalho ou aula na rotina, vale o dia todo, menos o sono. Fora do horário, o tempo conta, mas nada aparece.',
  custom: 'Fora do horário, o tempo conta, mas nada aparece.',
  always: 'A tela da intenção pode aparecer em qualquer momento do dia.',
};

const { rules, loadRules, savePrivacyRule, removePrivacyRule, togglePause, isPaused } = useMonitoring();
const allowed = computed(() =>
  rules.value.filter((rule) => !rule.recordSignal || rule.forcedLabel === 'productive'),
);
const matchType = ref<PrivacyMatchType>('domain');
const pattern = ref('');
const busy = ref(false);
const error = ref('');

onMounted(() => {
  void loadRules();
});

async function attempt(action: () => Promise<unknown>): Promise<boolean> {
  busy.value = true;
  error.value = '';
  try {
    await action();
    return true;
  } catch (err: unknown) {
    error.value = toApiError(err).serverMessage || 'Não foi possível salvar agora. Tente de novo.';
    return false;
  } finally {
    busy.value = false;
  }
}

async function add() {
  const text = cleaned(pattern.value, matchType.value);
  if (!text) return;
  const saved = await attempt(() =>
    savePrivacyRule({
      pattern: text,
      matchType: matchType.value,
      recordSignal: true,
      allowAi: true,
      forcedLabel: 'productive',
    }),
  );
  if (saved) pattern.value = '';
}

/** Um endereço colado inteiro vira só o domínio, que é o que o Guardião compara. */
function cleaned(text: string, type: PrivacyMatchType): string {
  const value = text.trim().toLowerCase();
  if (type !== 'domain') return value;
  return (
    value
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split(/[/?#:]/)[0] ?? ''
  );
}

const change = (patch: Partial<GuardianSchedule>) => emit('change', { ...props.schedule, ...patch });

function changeMode(event: Event) {
  change({ mode: (event.target as HTMLSelectElement).value as GuardianSchedule['mode'] });
}

function toggleDay(day: number) {
  const days = props.schedule.daysOfWeek;
  const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort();
  if (next.length) change({ daysOfWeek: next });
}

const pad = (n: number) => String(n).padStart(2, '0');
const toTime = (minute: number) => `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`;

function changeTime(field: 'startMinute' | 'endMinute', event: Event) {
  const [hours, minutes] = (event.target as HTMLInputElement).value.split(':').map(Number);
  if (hours === undefined || minutes === undefined || Number.isNaN(hours + minutes)) return;
  change({ [field]: hours * 60 + minutes });
}
</script>

<style scoped>
.guardian-controls {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px;
  background: rgba(255, 246, 224, 0.45);
  border: 1.5px solid rgba(106, 69, 32, 0.35);
  border-radius: 10px;
}
.guardian-row,
.guardian-custom,
.guardian-add {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.guardian-row {
  justify-content: space-between;
}
.guardian-field {
  display: grid;
  gap: 4px;
}
.guardian-hint,
.guardian-error {
  margin: 0;
  line-height: 1.45;
}
.guardian-error {
  color: #7d1b15;
  font-weight: 700;
}
.guardian-days {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  width: 100%;
}
.guardian-controls select,
.guardian-controls input {
  min-width: 0;
  padding: 5px 8px;
  background: rgba(255, 252, 242, 0.85);
  border: 1px solid rgba(106, 69, 32, 0.45);
  border-radius: 6px;
  color: #35190a;
  font-size: 12px;
}
.guardian-controls button {
  min-height: 28px;
  padding: 4px 9px;
  background: rgba(255, 252, 242, 0.85);
  border: 1.5px solid #6a4520;
  border-radius: 7px;
  color: #35190a;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}
.guardian-controls button[aria-pressed='true'],
.guardian-row button,
.guardian-add button {
  background: linear-gradient(180deg, #f3d79b 0%, #dfba72 100%);
}
.guardian-controls button:disabled {
  opacity: 0.55;
  cursor: default;
}
.guardian-add {
  margin-top: 8px;
}
.guardian-add input {
  flex: 1;
  min-width: 120px;
}
.guardian-allowed {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}
.guardian-allowed li {
  display: flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  padding: 2px 4px 2px 8px;
  background: rgba(255, 252, 242, 0.85);
  border: 1px solid rgba(106, 69, 32, 0.45);
  border-radius: 999px;
  overflow-wrap: anywhere;
}
.guardian-allowed button {
  min-width: 24px;
  min-height: 24px;
  padding: 0;
  background: none;
  border: none;
}
</style>
