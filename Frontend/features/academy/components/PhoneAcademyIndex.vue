<!--
  A trilha aberta no celular: o cartão com o percurso dos módulos e o estudo de agora, e o índice das ferramentas, cada
  uma com a situação dela. Fica no lugar do velino e das fitas do computador.
-->
<template>
  <div class="academy-index">
    <section class="trail-card">
      <svg v-if="track.modules.length" class="trail-seal" viewBox="0 0 46 58" aria-hidden="true">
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
        <text x="23" y="23">{{ summary.progressPercent }}%</text>
      </svg>
      <h2 class="trail-title">{{ track.title }}</h2>
      <p class="trail-sub">{{ subtitle }}</p>

      <template v-if="track.modules.length">
        <button
          type="button"
          class="trail-path"
          :aria-label="`Ver o roteiro: ${summary.completedModules} de ${summary.totalModules} módulos concluídos`"
          @click="$emit('open', 'roadmap')"
        >
          <svg :viewBox="`0 0 ${PATH_W} 44`" aria-hidden="true">
            <path :d="curve(steps)" class="path-todo" />
            <path v-if="walked.length > 1" :d="curve(walked)" class="path-done" />
            <g v-for="step in steps" :key="step.number" :class="`is-${step.state}`">
              <circle v-if="step.state === 'now'" :cx="step.x" :cy="step.y" r="16" class="path-halo" />
              <circle :cx="step.x" :cy="step.y" :r="step.state === 'now' ? 12.5 : 9.5" />
              <path
                v-if="step.state === 'done'"
                :d="`M${step.x - 4} ${step.y}l3 3.2 5.2-6`"
                class="path-tick"
              />
              <text v-else :x="step.x" :y="step.y + 0.5">{{ step.number }}</text>
            </g>
          </svg>
        </button>
        <div class="trail-now">
          <p>
            {{ now.label }}
            <strong>{{ now.title }}</strong>
          </p>
          <button type="button" class="trail-go" @click="$emit('focus', now.id)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3l15 9-15 9z" /></svg>
            {{ current < 0 ? 'Rever' : 'Estudar' }}
          </button>
        </div>
      </template>

      <template v-else>
        <p class="trail-blank">O caminho desta trilha ainda está em branco.</p>
        <div class="trail-start">
          <button type="button" class="trail-go" :disabled="planning" @click="$emit('plan')">
            {{ planning ? 'Montando…' : 'Gerar roteiro' }}
          </button>
          <button type="button" class="trail-go is-plain" @click="$emit('open', 'roadmap')">
            Montar à mão
          </button>
        </div>
      </template>
    </section>

    <h3 class="index-heading">Ferramentas da trilha</h3>

    <nav class="index-grid" aria-label="Ferramentas da trilha">
      <button
        v-for="tile in tiles"
        :key="tile.id"
        type="button"
        class="index-tile"
        :class="{ 'is-hot': tile.count }"
        :data-tool="tile.id"
        @click="tile.id === 'adjust' ? $emit('adjust') : $emit('open', tile.id)"
      >
        <PhoneAcademyMedal :name="tile.medal" />
        <span class="tile-text">
          <span class="tile-title">{{ tile.title }}</span>
          <span class="tile-status">{{ tile.status }}</span>
        </span>
        <b v-if="tile.count" class="tile-count" aria-hidden="true">{{ Math.min(tile.count, 99) }}</b>
      </button>
    </nav>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { currentModuleIndex, formatStudyDuration, type StudyTrack } from '../academy.types';
import { useAcademyPractice } from '../composables/useAcademyPractice';
import type { WorkspaceTab } from './academyTabs';
import PhoneAcademyMedal, { type MedalName } from './PhoneAcademyMedal.vue';

const props = defineProps<{
  track: StudyTrack;
  planning: boolean;
  hasMessages: boolean;
  /** muda quando uma folha fecha: os cartões e os quizzes podem ter mudado nela */
  visit: number;
}>();
defineEmits<{ open: [tab: WorkspaceTab]; focus: [moduleId: string]; plan: []; adjust: [] }>();

const PATH_W = 345;
/** quantos selos cabem na largura sem encostar um no outro */
const PATH_STEPS = 8;

const summary = computed(() => props.track.summary);
const current = computed(() => currentModuleIndex(props.track.modules));

const subtitle = computed(() => {
  const pace = `${props.track.weeklyHours}h por semana`;
  if (!props.track.modules.length) return pace;
  if (current.value < 0) return 'Trilha concluída';
  return `Restam ${formatStudyDuration(summary.value.remainingMinutes)} · ${pace}`;
});

interface Step {
  number: number;
  state: 'done' | 'now' | 'todo';
  x: number;
  y: number;
}

/** Os módulos em volta do atual, num caminho que sobe e desce. */
const steps = computed<Step[]>(() => {
  const mods = props.track.modules;
  const here = current.value < 0 ? mods.length - 1 : current.value;
  const start = Math.max(0, Math.min(here - 3, mods.length - PATH_STEPS));
  const shown = mods.slice(start, start + PATH_STEPS);
  const gap = shown.length > 1 ? (PATH_W - 34) / (shown.length - 1) : 0;
  return shown.map((mod, i) => ({
    number: start + i + 1,
    state: mod.status === 'completed' ? 'done' : start + i === current.value ? 'now' : 'todo',
    x: 17 + i * gap,
    y: i % 2 ? 15 : 29,
  }));
});

/** o trecho já andado vai do começo até o módulo de agora */
const walked = computed(() => {
  if (current.value < 0) return steps.value;
  return steps.value.filter((step) => step.number <= current.value + 1);
});

function curve(list: Step[]): string {
  return list
    .map((to, i) => {
      const from = list[i - 1];
      if (!from) return `M${to.x} ${to.y}`;
      const mid = (from.x + to.x) / 2;
      return `C${mid} ${from.y} ${mid} ${to.y} ${to.x} ${to.y}`;
    })
    .join('');
}

const now = computed(() => {
  const mods = props.track.modules;
  const mod = mods[current.value];
  if (!mod) return { id: mods[0]?.id ?? '', label: 'Você chegou ao fim', title: 'Reveja do começo' };
  const number = current.value + 1;
  let label = `Próximo: módulo ${number}`;
  if (mod.status === 'in_progress') label = `Você está no módulo ${number}`;
  else if (current.value === 0) label = 'Comece pelo módulo 1';
  return { id: mod.id, label, title: mod.title };
});

const { stats, quizzes, error, loadQueue, loadQuizzes } = useAcademyPractice();
/** sem resposta do servidor, o cartão não afirma que o baralho está vazio */
const counted = ref(false);
watch(
  () => [props.track.id, props.visit],
  async () => {
    void loadQuizzes(props.track.id);
    await loadQueue(props.track.id);
    counted.value = !error.value;
  },
  { immediate: true },
);

const plural = (n: number, one: string, many: string, none: string) =>
  n === 0 ? none : `${n} ${n === 1 ? one : many}`;

const cardsStatus = computed(() => {
  if (!counted.value) return 'Revisão espaçada';
  if (stats.value.due) return `${stats.value.due} para hoje`;
  return stats.value.total ? 'Em dia' : 'Nenhum ainda';
});
const lastScore = computed(
  () => quizzes.value.find((quiz) => quiz.scorePercent != null)?.scorePercent ?? null,
);

interface Tile {
  id: WorkspaceTab | 'adjust';
  medal: MedalName;
  title: string;
  status: string;
  /** o que espera por hoje, no selo de cera */
  count?: number;
}

const tiles = computed<Tile[]>(() => {
  const { completedModules, totalModules, resourcesCount, summariesCount, progressPercent } =
    summary.value;
  return [
    {
      id: 'roadmap',
      medal: 'map',
      title: 'Roteiro',
      status: totalModules
        ? `${completedModules} de ${plural(totalModules, 'módulo', 'módulos', '')}`
        : 'Em branco',
    },
    {
      id: 'research',
      medal: 'books',
      title: 'Materiais',
      status: plural(resourcesCount, 'link', 'links', 'Nenhum ainda'),
    },
    {
      id: 'summary',
      medal: 'page',
      title: 'Resumos',
      status: plural(summariesCount, 'explicação', 'explicações', 'Nenhum ainda'),
    },
    {
      id: 'chat',
      medal: 'sage',
      title: 'Tutor',
      status: props.hasMessages ? 'Seguir conversa' : 'Tire uma dúvida',
    },
    {
      id: 'flashcards',
      medal: 'scrolls',
      title: 'Cartões',
      status: cardsStatus.value,
      count: counted.value ? stats.value.due : 0,
    },
    {
      id: 'quiz',
      medal: 'quill',
      title: 'Quizzes',
      status: lastScore.value == null ? 'Teste o que sabe' : `Último: ${lastScore.value}%`,
    },
    { id: 'progress', medal: 'tree', title: 'Progresso', status: `${progressPercent}% concluído` },
    { id: 'adjust', medal: 'globe', title: 'Ajustar trilha', status: 'Meta e tutor' },
  ];
});
</script>

<style scoped src="./PhoneAcademyIndex.css"></style>
