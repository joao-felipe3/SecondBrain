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

      <div v-if="first?.repeat" class="scope" role="group" aria-label="O que mudar na série">
        <button
          v-for="option in SCOPES"
          :key="option.value"
          type="button"
          :aria-pressed="scope === option.value"
          @click="scope = option.value"
        >
          {{ option.title }}
        </button>
      </div>

      <label class="field">
        <span>O quê</span>
        <input ref="nameEl" v-model="name" type="text" maxlength="80" placeholder="Dentista" />
      </label>
      <div class="when">
        <label class="field">
          <span>Dia</span>
          <input v-model="date" type="date" required />
        </label>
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
      <label class="field">
        <span>Onde</span>
        <input v-model="place" type="text" maxlength="120" placeholder="Endereço ou link (opcional)" />
      </label>
      <div class="pair">
        <label class="field">
          <span>Avisar</span>
          <select v-model="noticeMinutes">
            <option v-for="option in notices" :key="option.title" :value="option.value">
              {{ option.title }}
            </option>
          </select>
        </label>
        <label v-if="canRepeat" class="field">
          <span>Repete</span>
          <select v-model="choice">
            <option v-for="option in choices" :key="option.value" :value="option.value">
              {{ option.title }}
            </option>
          </select>
        </label>
      </div>
      <div v-if="canRepeat && choice !== 'none'" class="pair">
        <div v-if="choice === 'custom'" class="field">
          <span id="commitment-every">A cada</span>
          <div class="every">
            <input
              v-model.number="every"
              type="number"
              min="1"
              max="99"
              inputmode="numeric"
              aria-labelledby="commitment-every"
            />
            <select v-model="unit" aria-label="Dias, semanas ou meses">
              <option value="day">dias</option>
              <option value="week">semanas</option>
              <option value="month">meses</option>
              <option v-if="first?.repeat?.unit === 'month-weekday'" value="month-weekday">
                meses, no mesmo dia da semana
              </option>
              <option v-if="first?.repeat?.unit === 'year'" value="year">anos</option>
            </select>
          </div>
        </div>
        <label class="field">
          <span>Até <small>(opcional)</small></span>
          <input v-model="until" type="date" :min="date" />
        </label>
      </div>
      <p v-if="noticeHint" class="hint">{{ noticeHint }}</p>
      <label class="field">
        <span>Anotação</span>
        <textarea v-model="note" rows="2" maxlength="500" placeholder="O que levar, com quem falar…" />
      </label>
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
import {
  USUAL_NOTICE,
  choiceOf,
  noticeChoices,
  presetOf,
  repeatChoices,
  type CommitmentRepeat,
  type OccurrenceScope,
  type RepeatChoice,
  type RepeatUnit,
} from '~/features/calendar/composables/commitmentRepeat';
import type { CommitmentDraft, Occurrence } from '~/features/calendar/composables/useCommitments';
import { usePushNotifications } from '~/composables/usePushNotifications';
import { useSettings } from '~/composables/useSettings';
import { dayToDate } from '~/composables/utils/dayKeys';
import { minutesText } from '~/features/tasks/composables/taskRow';

const props = defineProps<{
  /** O que se vai mudar; sem ele, é um novo. */
  commitment?: Commitment | null;
  day: string;
  save: (draft: CommitmentDraft, which?: Occurrence) => Promise<string | null>;
  erase: (commitment: Commitment, which?: Occurrence) => Promise<void>;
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
const place = ref(first?.place ?? '');
const note = ref(first?.note ?? '');
const noticeMinutes = ref<number | null>(first ? first.noticeMinutes : USUAL_NOTICE);
const notices = noticeChoices(noticeMinutes.value);
const error = ref('');
const busy = ref(false);
onMounted(() => nameEl.value?.focus());

// ---- repetição ----
const SCOPES: ReadonlyArray<{ value: OccurrenceScope; title: string }> = [
  { value: 'one', title: 'Só este dia' },
  { value: 'following', title: 'Deste em diante' },
];
const scope = ref<OccurrenceScope>('one');
const which = computed<Occurrence | undefined>(() =>
  first?.repeat ? { on: first.date, scope: scope.value } : undefined,
);
/** Um dia que sai da série não tem repetição própria. */
const canRepeat = computed(() => which.value?.scope !== 'one');
const choice = ref<RepeatChoice>(choiceOf(first?.repeat ?? null));
const every = ref<number | ''>(first?.repeat?.every ?? 15);
const unit = ref<RepeatUnit>(first?.repeat?.unit ?? 'day');
const until = ref(first?.repeat?.until ?? '');
/** No mesmo dia, a série ainda lembra de onde veio (o dia 31 num mês curto). */
const choices = computed(() =>
  repeatChoices(date.value || props.day, date.value === first?.date ? first?.repeat : null),
);
const repeat = computed<CommitmentRepeat | null>(() => {
  if (choice.value === 'none') return null;
  const rule = presetOf(choice.value) ?? { unit: unit.value, every: Number(every.value) };
  return { ...rule, until: until.value || null };
});

// ---- aviso ----
const { effective } = useSettings();
const { subscribed, checkThisDevice } = usePushNotifications();
onMounted(() => void checkThisDevice().catch(() => undefined));
const noticeHint = computed(() => {
  const from = minuteOf(start.value);
  if (noticeMinutes.value === null || from === null || !date.value) return '';
  if (effective.value.silenceNotifications) {
    return 'Notificações silenciadas nas Configurações: o aviso não chega.';
  }
  if (!effective.value.pushNotificationsEnabled || !subscribed.value) {
    return 'Avisos desligados neste aparelho: ligue em Configurações, Jogo.';
  }
  const at = dayToDate(date.value).setHours(0, from - noticeMinutes.value, 0, 0);
  return at < Date.now() ? 'A hora desse aviso já passou: para este dia, ele não chega.' : '';
});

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

const isInterval = (value: number) => Number.isInteger(value) && value >= 1 && value <= 99;

async function submit() {
  const startMinute = minuteOf(start.value);
  if (!name.value.trim()) error.value = 'Dê um nome ao compromisso.';
  else if (!date.value) error.value = 'Escolha o dia.';
  else if (startMinute === null || duration.value === null) error.value = 'Escolha as horas.';
  else if (duration.value < 5) error.value = 'O compromisso precisa durar pelo menos 5 minutos.';
  else if (canRepeat.value && repeat.value && !isInterval(repeat.value.every)) {
    error.value = 'O intervalo vai de 1 a 99.';
  } else if (canRepeat.value && repeat.value?.until && repeat.value.until < date.value) {
    error.value = 'A repetição não pode acabar antes de começar.';
  } else {
    busy.value = true;
    const failure = await props.save(
      {
        id: first?.id,
        name: name.value.trim(),
        date: date.value,
        startMinute,
        durationMinutes: duration.value,
        place: place.value.trim() || null,
        note: note.value.trim() || null,
        noticeMinutes: noticeMinutes.value,
        repeat: canRepeat.value ? repeat.value : null,
      },
      which.value,
    );
    busy.value = false;
    error.value = failure ?? '';
    if (!failure) emit('saved', date.value);
  }
}

async function remove() {
  if (!first) return;
  busy.value = true;
  await props.erase(first, which.value);
  emit('close');
}
</script>

<style scoped src="./CommitmentCard.css"></style>
