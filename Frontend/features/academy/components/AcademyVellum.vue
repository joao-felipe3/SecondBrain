<!--
  O que o velino mostra: um resumo curto da aba aberta nas fitas, com os atalhos dela. O conteúdo completo fica na
  folha grande (AcademyRoadmapPanel).
-->
<template>
  <div class="vel" :class="`vel-${tab}`">
    <header class="vel-head">
      <h2 :title="track.title">{{ tab === 'roadmap' ? track.title : HEADINGS[tab] }}</h2>
      <slot name="tutor" />
    </header>
    <p class="vel-sub">{{ subtitle }}</p>

    <div class="vel-body">
      <template v-if="tab === 'roadmap'">
        <div
          v-if="track.modules.length"
          class="vel-segments"
          role="progressbar"
          aria-label="Progresso da trilha"
          :aria-valuenow="track.summary.progressPercent"
          aria-valuemin="0"
          aria-valuemax="100"
        >
          <i v-for="mod in track.modules" :key="mod.id" :class="`is-${mod.status}`" />
        </div>
        <ol v-if="track.modules.length" class="vel-path">
          <li v-for="row in path" :key="row.mod.id" :class="`is-${row.state}`">
            <span class="vel-seal" aria-hidden="true">{{
              row.state === 'done' ? '✓' : row.index + 1
            }}</span>
            <span class="vel-name">{{ row.mod.title }}</span>
            <em
              ><span v-if="row.state === 'now'" class="vel-here">você está aqui · </span
              >{{ row.note }}</em
            >
          </li>
        </ol>
        <p v-else class="vel-empty">O caminho desta trilha ainda está em branco.</p>
      </template>

      <template v-else-if="tab === 'research'">
        <p v-if="!resources.length" class="vel-empty">Nenhum material guardado para este módulo.</p>
        <ul v-else class="vel-list">
          <li v-for="res in resources.slice(0, 3)" :key="res.id">
            <span class="vel-tag">{{ res.kind }}</span>
            <a class="vel-name" :href="res.url" target="_blank" rel="noopener noreferrer">{{
              res.title
            }}</a>
          </li>
        </ul>
      </template>

      <template v-else-if="tab === 'summary'">
        <div class="vel-chips" role="group" aria-label="Profundidade da explicação">
          <button
            v-for="item in DEPTHS"
            :key="item.id"
            type="button"
            :aria-pressed="depth === item.id"
            @click="depth = item.id"
          >
            {{ item.label }}
          </button>
        </div>
        <p v-if="currentSummary" class="vel-quote">
          {{ currentSummary.analogy || currentSummary.summary }}
        </p>
        <p v-else class="vel-empty">Ainda sem explicação neste nível.</p>
      </template>

      <template v-else-if="tab === 'chat'">
        <p v-if="!messages.length" class="vel-empty">Tire uma dúvida com {{ track.tutor.name }}.</p>
        <p v-for="msg in messages.slice(-2)" :key="msg.id" class="vel-bubble" :class="`is-${msg.role}`">
          {{ msg.content }}
        </p>
        <form class="vel-ask" @submit.prevent="send">
          <input
            v-model="question"
            type="text"
            maxlength="1200"
            placeholder="Pergunte ao tutor…"
            aria-label="Pergunta ao tutor"
          />
          <button type="submit" class="vel-send" :disabled="chatSending || !question.trim()">
            {{ chatSending ? '…' : 'Enviar' }}
          </button>
        </form>
      </template>

      <template v-else-if="tab === 'flashcards'">
        <p class="vel-big">
          <strong>{{ stats.due }}</strong>
          <span>{{ stats.due === 1 ? 'cartão para hoje' : 'cartões para hoje' }}</span>
        </p>
        <dl class="vel-stats">
          <div>
            <dt>Novos</dt>
            <dd>{{ stats.newCount }}</dd>
          </div>
          <div>
            <dt>Aprendendo</dt>
            <dd>{{ stats.learning }}</dd>
          </div>
          <div>
            <dt>Maduros</dt>
            <dd>{{ stats.mature }}</dd>
          </div>
          <div>
            <dt>No baralho</dt>
            <dd>{{ stats.total }}</dd>
          </div>
        </dl>
      </template>

      <template v-else-if="tab === 'quiz'">
        <p v-if="!quizzes.length" class="vel-empty">Nenhum quiz feito nesta trilha.</p>
        <ul v-else class="vel-list">
          <li v-for="quiz in quizzes.slice(0, 3)" :key="quiz.id">
            <span class="vel-score">{{
              quiz.scorePercent == null ? '–' : `${quiz.scorePercent}%`
            }}</span>
            <span class="vel-name">{{ quiz.moduleTitle }}</span>
          </li>
        </ul>
      </template>

      <template v-else>
        <div class="vel-medal-row">
          <span class="vel-medal">{{ track.summary.progressPercent }}%</span>
          <dl class="vel-stats">
            <div>
              <dt>Módulos</dt>
              <dd>{{ track.summary.completedModules }}/{{ track.summary.totalModules }}</dd>
            </div>
            <div>
              <dt>Links</dt>
              <dd>{{ track.summary.resourcesCount }}</dd>
            </div>
            <div>
              <dt>Resumos</dt>
              <dd>{{ track.summary.summariesCount }}</dd>
            </div>
            <div>
              <dt>Restante</dt>
              <dd>{{ formatStudyDuration(track.summary.remainingMinutes) }}</dd>
            </div>
          </dl>
        </div>
      </template>
    </div>

    <footer class="vel-acts">
      <template v-if="tab === 'roadmap'">
        <template v-if="track.modules.length">
          <button type="button" class="pt-btn is-primary" @click="$emit('focus')">Modo Estudo</button>
          <button type="button" class="pt-btn" @click="$emit('open')">
            Ver {{ track.modules.length === 1 ? 'o módulo' : `os ${track.modules.length} módulos` }}
          </button>
        </template>
        <template v-else>
          <button type="button" class="pt-btn is-primary" :disabled="planning" @click="$emit('plan')">
            {{ planning ? 'Montando…' : 'Gerar roadmap' }}
          </button>
          <button type="button" class="pt-btn" @click="$emit('open')">Montar à mão</button>
        </template>
      </template>
      <template v-else-if="tab === 'research'">
        <button
          type="button"
          class="pt-btn is-primary"
          :disabled="curating || !selectedModule"
          @click="selectedModule && $emit('curate', selectedModule.id)"
        >
          {{ curating ? 'Curando…' : 'Curar links' }}
        </button>
        <button type="button" class="pt-btn" @click="$emit('open')">Abrir pesquisa</button>
      </template>
      <template v-else-if="tab === 'summary'">
        <button
          type="button"
          class="pt-btn is-primary"
          :disabled="summarizing || !selectedModule"
          @click="selectedModule && $emit('generate', selectedModule.id, depth)"
        >
          {{ summarizing ? 'Gerando…' : currentSummary ? 'Gerar de novo' : 'Gerar explicação' }}
        </button>
        <button type="button" class="pt-btn" @click="$emit('open')">Ler completo</button>
      </template>
      <button v-else-if="tab === 'chat'" type="button" class="pt-btn" @click="$emit('open')">
        Abrir conversa
      </button>
      <template v-else-if="tab === 'flashcards'">
        <button type="button" class="pt-btn is-primary" @click="$emit('open', 'review')">
          Revisar agora
        </button>
        <button type="button" class="pt-btn" @click="$emit('open', 'deck')">Ver baralho</button>
      </template>
      <button v-else-if="tab === 'quiz'" type="button" class="pt-btn is-primary" @click="$emit('open')">
        Praticar
      </button>
      <template v-else>
        <button type="button" class="pt-btn is-primary" @click="$emit('open')">Ver o mapa</button>
        <button
          type="button"
          class="pt-btn"
          :disabled="exporting"
          @click="exportTrackMarkdown(track.id)"
        >
          Exportar
        </button>
      </template>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  formatStudyDuration,
  type StudyModule,
  type StudySummaryDepth,
  type StudyTrack,
  type TutorMessage,
} from '../academy.types';
import { useAcademyMastery } from '../composables/useAcademyMastery';
import { useAcademyPractice } from '../composables/useAcademyPractice';
import type { WorkspaceTab } from './academyTabs';

const props = defineProps<{
  tab: WorkspaceTab;
  track: StudyTrack;
  selectedModule: StudyModule | null;
  messages: TutorMessage[];
  planning: boolean;
  curating: boolean;
  summarizing: boolean;
  chatSending: boolean;
  /** quantos módulos o caminho mostra: o velino do celular é mais alto */
  rows: number;
}>();

const emit = defineEmits<{
  open: [view?: 'review' | 'deck'];
  focus: [];
  plan: [];
  curate: [moduleId: string];
  generate: [moduleId: string, depth: StudySummaryDepth];
  ask: [payload: { question: string; moduleId: string | null; useWeb: boolean }];
}>();

const HEADINGS: Record<WorkspaceTab, string> = {
  roadmap: 'Roteiro',
  research: 'Materiais',
  summary: 'Resumos',
  chat: 'Conversa',
  flashcards: 'Cartões',
  quiz: 'Quizzes',
  progress: 'Progresso',
};

const DEPTHS: ReadonlyArray<{ id: StudySummaryDepth; label: string }> = [
  { id: 'eli10', label: 'Para 10 anos' },
  { id: 'practical', label: 'Prático' },
  { id: 'deep', label: 'Aprofundado' },
];

const { stats, quizzes, loadQueue, loadQuizzes } = useAcademyPractice();
const { exporting, exportTrackMarkdown } = useAcademyMastery();

const depth = ref<StudySummaryDepth>('practical');
const question = ref('');

const resources = computed(() => props.selectedModule?.resources ?? []);
const currentSummary = computed(() =>
  [...(props.selectedModule?.summaries ?? [])].reverse().find((item) => item.depth === depth.value),
);

const currentIndex = computed(() => {
  const mods = props.track.modules;
  const doing = mods.findIndex((mod) => mod.status === 'in_progress');
  return doing >= 0 ? doing : mods.findIndex((mod) => mod.status !== 'completed');
});

/** Cabem poucos módulos no velino: o anterior ao atual, o atual e os seguintes. */
const path = computed(() => {
  const mods = props.track.modules;
  const now = currentIndex.value;
  const start = Math.max(0, Math.min((now < 0 ? mods.length : now) - 1, mods.length - props.rows));
  return mods.slice(start, start + props.rows).map((mod, offset) => {
    const index = start + offset;
    const state = mod.status === 'completed' ? 'done' : index === now ? 'now' : 'todo';
    const duration = formatStudyDuration(mod.estimatedMinutes);
    const note = state === 'done' ? 'concluído' : duration;
    return { mod, index, state, note };
  });
});

const subtitle = computed(() => {
  const { summary, weeklyHours, tutor } = props.track;
  const moduleTitle = props.selectedModule?.title ?? 'sem módulos ainda';
  switch (props.tab) {
    case 'roadmap':
      return `${summary.completedModules} de ${summary.totalModules} módulos · restam ${formatStudyDuration(summary.remainingMinutes)} · ${weeklyHours}h por semana`;
    case 'chat':
      return `com ${tutor.name} · ${moduleTitle}`;
    case 'flashcards':
      return 'revisão espaçada desta trilha';
    case 'quiz':
      return 'suas últimas tentativas';
    case 'progress':
      return props.track.title;
    default:
      return moduleTitle;
  }
});

function send() {
  const text = question.value.trim();
  if (!text) return;
  emit('ask', { question: text, moduleId: props.selectedModule?.id ?? null, useWeb: false });
  question.value = '';
}

onMounted(() => {
  if (props.tab === 'flashcards') void loadQueue(props.track.id);
  if (props.tab === 'quiz') void loadQuizzes(props.track.id);
});
</script>
