<!--
  O Campo de Treino no celular: a arena no alto, a semana em escudos, o cartão do dia e as seis ferramentas, cada uma
  com a situação dela. O topo e o índice usam o mesmo desenho da Academia dos Sábios.
-->
<template>
  <div class="training-hall">
    <header class="academy-top">
      <div class="top-scene" aria-hidden="true"><div class="top-art is-arena" /></div>
      <NuxtLink to="/city" class="top-back"><span aria-hidden="true">‹</span> Mapa</NuxtLink>
      <div class="top-beam">
        <h1 class="top-plate">Campo de Treino</h1>
      </div>
      <PhoneTrainingRack :days="days" :selected="picked" @select="pick" />
      <div class="top-board" aria-hidden="true" />
    </header>

    <div class="academy-index">
      <section class="trail-card" aria-label="Treino do dia">
        <svg v-if="total" class="trail-seal" viewBox="0 0 46 58" aria-hidden="true">
          <path d="M10 30l-4 26 9-6 8 7V30zM36 30l4 26-9-6-8 7V30z" fill="#24633d" stroke="#123420" />
          <circle cx="23" cy="22" r="20" fill="#2f7a4b" stroke="#123420" stroke-width="1.5" />
          <circle
            cx="23"
            cy="22"
            r="15.5"
            fill="none"
            stroke="#e5d08a"
            stroke-width="1.2"
            stroke-dasharray="2 2"
          />
          <text x="23" y="23">{{ done }}/{{ total }}</text>
        </svg>

        <p class="day-when">
          {{ card.when }}
          <button v-if="card.more" type="button" @click="turn += 1">ver o outro</button>
        </p>
        <h2 class="trail-title">{{ card.title }}</h2>
        <p class="trail-sub">{{ card.sub }}</p>

        <ul v-if="card.exercises.length" class="day-list">
          <li v-for="(ex, i) in card.exercises" :key="i">
            <span>{{ ex.name }}</span>
            <b>{{ ex.targetSets }} × {{ ex.targetReps }}</b>
          </li>
        </ul>

        <div class="day-actions">
          <button
            v-if="card.main"
            type="button"
            class="trail-go"
            :disabled="busy"
            @click="card.main.run()"
          >
            <svg v-if="card.main.play" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 3l15 9-15 9z" />
            </svg>
            {{ card.main.text }}
          </button>
          <button v-if="!draft" type="button" class="trail-go is-plain" @click="$emit('free')">
            Treino livre
          </button>
        </div>

        <p v-if="note" class="day-note"><PhoneHourglass /> {{ note }}</p>
      </section>

      <h3 class="index-heading">Seu treino</h3>

      <nav class="index-grid" aria-label="Seu treino">
        <button
          v-for="tile in tiles"
          :key="tile.id"
          type="button"
          class="index-tile"
          :data-tool="tile.id"
          @click="$emit('open', tile.id)"
        >
          <PhoneTrainingMedal :name="tile.medal" />
          <span class="tile-text">
            <span class="tile-title">{{ tile.title }}</span>
            <span class="tile-status">{{ tile.status }}</span>
          </span>
        </button>
      </nav>
    </div>
  </div>
</template>

<script lang="ts">
export type TrainingTool = 'micro' | 'progress' | 'cardio' | 'macro' | 'catalog' | 'pain';
</script>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { todayDateKeyLocal } from '~/features/home/kitchen.types';
import type { TrainingDayImpact } from '~/features/home/health-review.types';
import type {
  ActiveWorkoutDraft,
  ExerciseItem,
  MacrocycleItem,
  MicrocycleSession,
  MicrocycleWeek,
  PainLogItem,
  PlannedExercise,
  TrainingAnalytics,
} from '../training.types';
import { cycleStatus, hourText, impactLine, painStatus, rackDays, sessionLine } from '../phoneTraining';
import PhoneHourglass from './PhoneHourglass.vue';
import PhoneTrainingMedal, { type TrainingMedal } from './PhoneTrainingMedal.vue';
import PhoneTrainingRack from './PhoneTrainingRack.vue';

const props = defineProps<{
  week: MicrocycleWeek | null;
  weekStart: string;
  impact: TrainingDayImpact | null;
  analytics: TrainingAnalytics | null;
  macrocycles: MacrocycleItem[];
  exercises: ExerciseItem[];
  painLogs: PainLogItem[];
  draft: ActiveWorkoutDraft | null;
  queued: number;
  loading: boolean;
  busy: boolean;
}>();
const emit = defineEmits<{
  open: [tool: TrainingTool];
  start: [session: MicrocycleSession];
  free: [];
  resume: [];
  'rest-day': [date: string];
}>();

const today = todayDateKeyLocal();
const days = computed(() => rackDays(props.week, props.weekStart, today));
const total = computed(() => days.value.reduce((n, day) => n + day.sessions.length, 0));
const done = computed(
  () => props.week?.sessions.filter((session) => session.status === 'done').length ?? 0,
);

const picked = ref(today);
/** num dia com mais de um treino, qual deles o cartão mostra */
const turn = ref(0);
function pick(key: string) {
  picked.value = key;
  turn.value = 0;
}

interface DayCard {
  when: string;
  title: string;
  sub: string;
  exercises: PlannedExercise[];
  more?: boolean;
  main?: { text: string; play?: boolean; run: () => void };
}

/** quantos exercícios cabem no cartão sem empurrar as ferramentas para fora da tela */
const SHOWN = 3;

const card = computed<DayCard>(() => {
  const draft = props.draft;
  if (draft) {
    const sets = draft.exercises.flatMap((ex) => ex.sets);
    return {
      when: 'Treino em andamento',
      title: draft.title,
      sub: sets.length
        ? `${sets.filter((set) => set.completed).length} de ${sets.length} séries feitas`
        : 'Escolha o primeiro exercício',
      exercises: [],
      main: { text: 'Continuar', play: true, run: () => emit('resume') },
    };
  }

  const day = days.value.find((d) => d.key === picked.value) ?? days.value[0]!;
  const when = day.today ? 'Hoje' : day.name;
  const open = day.sessions.filter((s) => s.status !== 'done');
  const list = [...open, ...day.sessions.filter((s) => s.status === 'done')];
  const session = list[turn.value % Math.max(1, list.length)];

  if (session) {
    const isDone = session.status === 'done';
    return {
      when: isDone ? `${when}, treino feito` : `${when} às ${hourText(session.plannedMinute)}`,
      title: session.title,
      sub: sessionLine(session),
      exercises: session.plannedExercises.slice(0, SHOWN),
      more: list.length > 1,
      main: isDone
        ? undefined
        : {
            text: day.today ? 'Treinar' : 'Fazer agora',
            play: true,
            run: () => emit('start', session),
          },
    };
  }
  if (props.loading && !props.week) {
    return { when, title: 'Abrindo a arena…', sub: 'Buscando a sua semana', exercises: [] };
  }
  if (!total.value) {
    return {
      when: 'Esta semana',
      title: 'Nenhum treino marcado',
      sub: 'Escolha os dias ou comece um treino livre.',
      exercises: [],
      main: { text: 'Montar a semana', run: () => emit('open', 'micro') },
    };
  }
  return {
    when,
    title: 'Dia de descanso',
    sub: 'Descansar também faz parte do plano.',
    exercises: [],
    main:
      day.today && props.impact?.isRecoveryOrRestDay
        ? { text: 'Marcar descanso', run: () => emit('rest-day', day.key) }
        : undefined,
  };
});

const note = computed(() => {
  if (props.queued) {
    return props.queued === 1
      ? '1 treino guardado, à espera da internet.'
      : `${props.queued} treinos guardados, à espera da internet.`;
  }
  return picked.value === today ? impactLine(props.impact) : '';
});

const plural = (n: number, one: string, many: string, none: string) =>
  n === 0 ? none : `${n} ${n === 1 ? one : many}`;

interface Tile {
  id: TrainingTool;
  medal: TrainingMedal;
  title: string;
  status: string;
}
const tiles = computed<Tile[]>(() => {
  const { analytics } = props;
  const minutes = analytics?.cardioSummary.weekMinutes ?? 0;
  const records = analytics?.exerciseRecords.length ?? 0;
  return [
    {
      id: 'micro',
      medal: 'clock',
      title: 'Semana',
      status: plural(total.value, 'sessão', 'sessões', 'Em branco'),
    },
    {
      id: 'progress',
      medal: 'plants',
      title: 'Evolução',
      status: plural(records, 'recorde', 'recordes', 'Suas marcas'),
    },
    {
      id: 'cardio',
      medal: 'brazier',
      title: 'Cardio',
      status: minutes ? `${minutes} min` : 'Nada na semana',
    },
    {
      id: 'macro',
      medal: 'hourglass',
      title: 'Ciclo',
      status: cycleStatus(props.week, props.macrocycles),
    },
    {
      id: 'catalog',
      medal: 'armor',
      title: 'Exercícios',
      status: props.exercises.length ? `${props.exercises.length} no catálogo` : 'Catálogo vazio',
    },
    { id: 'pain', medal: 'potions', title: 'Dor', status: painStatus(props.painLogs, today) },
  ];
});
</script>

<style scoped src="~/features/academy/components/PhoneAcademyTop.css"></style>
<style scoped src="~/features/academy/components/PhoneAcademyIndex.css"></style>
<style scoped src="./PhoneTrainingHome.css"></style>
