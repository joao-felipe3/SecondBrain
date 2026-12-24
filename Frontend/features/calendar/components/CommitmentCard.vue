<!-- Cartão do compromisso com hora: criar, mudar e apagar. -->
<template>
  <div class="scrim" @click.self="emit('close')">
    <form
      class="card"
      role="dialog"
      aria-modal="true"
      :aria-label="commitment ? `Compromisso: ${commitment.name}` : 'Novo compromisso'"
      novalidate
      @keydown.esc.stop="emit('close')"
      @submit.prevent="submit"
    >
      <header class="head">
        <h2 class="title">{{ commitment ? 'Compromisso' : 'Novo compromisso' }}</h2>
        <button type="button" class="close" aria-label="Fechar" @click="emit('close')">✕</button>
      </header>

      <label class="field">
        <span>O quê</span>
        <input ref="nameEl" v-model="name" type="text" maxlength="80" placeholder="Dentista" />
      </label>
      <label class="field">
        <span>Dia</span>
        <input v-model="date" type="date" required />
      </label>
      <div class="hours">
        <label class="field">
          <span>Das</span>
          <input v-model="start" type="time" required @change="followStart" />
        </label>
        <label class="field">
          <span>Às</span>
          <input v-model="end" type="time" required />
        </label>
      </div>
      <p class="hint">{{ hint }}</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <footer class="actions">
        <button type="submit" class="btn primary" :disabled="busy">
          {{ commitment ? 'Salvar' : 'Marcar' }}
        </button>
        <button v-if="commitment" type="button" class="btn" :disabled="busy" @click="remove">
          Apagar
        </button>
      </footer>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { clock } from '~/composables/utils/dayAllocation';
import type { Commitment } from '~/features/calendar/composables/calendarDays';
import type { CommitmentDraft } from '~/features/calendar/composables/useCommitments';
import { minutesText } from '~/features/tasks/composables/taskRow';

const props = defineProps<{
  /** O que se vai mudar; sem ele, é um novo. */
  commitment?: Commitment | null;
  day: string;
  save: (draft: CommitmentDraft) => Promise<string | null>;
  erase: (commitment: Commitment) => Promise<void>;
}>();
const emit = defineEmits<{ close: []; saved: [day: string] }>();

const DAY = 24 * 60;
const HOUR = 60;
const minuteOf = (time: string) => {
  const match = /^(\d{2}):(\d{2})/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};
const first = props.commitment;
const startsAt = first?.startMinute ?? 9 * HOUR;

const nameEl = ref<HTMLInputElement | null>(null);
const name = ref(first?.name ?? '');
const date = ref(first?.date ?? props.day);
const start = ref(clock(startsAt));
const end = ref(clock(startsAt + (first?.durationMinutes ?? HOUR)));
const error = ref('');
const busy = ref(false);
onMounted(() => nameEl.value?.focus());

/** Fim antes do começo é no dia seguinte; iguais, o dia inteiro. */
const duration = computed(() => {
  const [from, to] = [minuteOf(start.value), minuteOf(end.value)];
  return from === null || to === null ? null : (to - from + DAY) % DAY || DAY;
});
const hint = computed(() => {
  const from = minuteOf(start.value);
  if (from === null || duration.value === null) return 'Diga a hora de começar e a de terminar.';
  const next = from + duration.value > DAY ? ', até o dia seguinte' : '';
  return `${minutesText(duration.value)}${next}. Sai do tempo livre do dia.`;
});

/** Mudar o começo leva o fim junto: a duração continua a mesma. */
let lastStart = startsAt;
function followStart() {
  const [from, to] = [minuteOf(start.value), minuteOf(end.value)];
  if (from === null) return;
  if (to !== null) end.value = clock(to + from - lastStart);
  lastStart = from;
}

async function submit() {
  const startMinute = minuteOf(start.value);
  if (!name.value.trim()) error.value = 'Dê um nome ao compromisso.';
  else if (!date.value) error.value = 'Escolha o dia.';
  else if (startMinute === null || duration.value === null) error.value = 'Escolha as horas.';
  else if (duration.value < 5) error.value = 'O compromisso precisa durar pelo menos 5 minutos.';
  else {
    busy.value = true;
    const failure = await props.save({
      id: first?.id,
      name: name.value.trim(),
      date: date.value,
      startMinute,
      durationMinutes: duration.value,
    });
    busy.value = false;
    error.value = failure ?? '';
    if (!failure) emit('saved', date.value);
  }
}

async function remove() {
  if (!first) return;
  busy.value = true;
  await props.erase(first);
  emit('close');
}
</script>

<style scoped>
/* o mesmo papel do cartão da missão (CalendarTaskCard) */
.scrim {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: grid;
  place-items: center;
  background: rgba(10, 5, 2, 0.55);
}

.card {
  box-sizing: border-box;
  width: min(400px, calc(100vw - 32px));
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  padding: 20px 22px 18px;
  border: 3px solid #5a2f12;
  border-radius: 10px;
  background:
    radial-gradient(ellipse at 40% 20%, rgba(255, 246, 220, 0.55), transparent 70%),
    linear-gradient(170deg, #f6e4b6 0%, #e4c78a 100%);
  color: #3a2410;
  font-family: var(--font-guild-body, sans-serif);
  box-shadow:
    inset 0 0 28px rgba(150, 100, 40, 0.35),
    0 18px 40px rgba(0, 0, 0, 0.65);
}

.head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}

.title {
  flex: 1;
  margin: 0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.15rem;
  line-height: 1.2;
}

.close {
  flex: 0 0 auto;
  width: 44px;
  height: 44px;
  margin: -8px -8px -8px 0;
  border: 0;
  background: none;
  color: inherit;
  font-size: 1rem;
  cursor: pointer;
}

.field {
  display: grid;
  gap: 4px;
  margin-bottom: 12px;
  font-weight: 700;
}

.hours {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.field input {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 44px;
  padding: 5px 10px;
  border: 1px solid rgba(90, 47, 18, 0.6);
  border-radius: 4px;
  background: rgba(255, 250, 235, 0.85);
  color: #3a2410;
  /* menos de 16px faz o iPhone dar zoom ao tocar no campo */
  font: 500 1rem var(--font-guild-body, sans-serif);
}

.field input::placeholder {
  color: #7d6343;
}

.hint {
  margin: 0 0 14px;
  color: #5b3d22;
  font-size: 0.88rem;
}

.error {
  margin: -6px 0 14px;
  color: #8e1408;
  font-size: 0.88rem;
  font-weight: 700;
}

.actions {
  display: flex;
  gap: 10px;
}

.btn {
  flex: 1;
  min-height: 44px;
  padding: 9px 12px;
  border: 1px solid #5a2f12;
  border-radius: 6px;
  background: linear-gradient(180deg, #8a5a2c 0%, #5c3a1e 100%);
  color: #f6e4b6;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-weight: 700;
  cursor: pointer;
}

.btn.primary {
  background: linear-gradient(180deg, #a3301f 0%, #6e1408 100%);
}

.btn:hover:not(:disabled) {
  filter: brightness(1.12);
}

.btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.btn:focus-visible,
.close:focus-visible,
.field input:focus-visible {
  outline: 2px solid #8e1408;
  outline-offset: 2px;
}
</style>
