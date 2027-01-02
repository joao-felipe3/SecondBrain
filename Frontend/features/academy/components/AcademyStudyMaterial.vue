<template>
  <section class="study-material" aria-label="Material de estudo">
    <p class="academy-section-sub">
      Estimado: {{ formatStudyDuration(module.estimatedMinutes) }}
      <template v-if="loggedMinutes !== undefined">
        · Acumulado: <strong>{{ formatStudyDuration(loggedMinutes) }}</strong>
      </template>
      <template v-if="averageRpe"> · RPE médio: {{ averageRpe }}/10</template>
    </p>
    <div v-if="module.summaries.length > 1" class="academy-inline-row">
      <button
        v-for="item in module.summaries"
        :key="item.id"
        type="button"
        class="academy-chip"
        :class="{ 'is-active': selectedDepth === item.depth }"
        @click="selectedDepth = item.depth"
      >
        {{ SUMMARY_DEPTH_LABELS[item.depth] }}
      </button>
    </div>

    <p v-if="module.summary" class="academy-reading-lead">{{ module.summary }}</p>

    <article v-if="activeSummary" class="academy-reading-summary">
      <div class="academy-summary-body">{{ activeSummary.summary }}</div>
      <blockquote v-if="activeSummary.analogy" class="academy-analogy-box">
        <strong>Analogia</strong>
        <p>{{ activeSummary.analogy }}</p>
      </blockquote>
      <ul v-if="activeSummary.keyPoints.length" class="academy-objectives">
        <li v-for="kp in activeSummary.keyPoints" :key="kp">{{ kp }}</li>
      </ul>
      <p v-if="activeSummary.checkQuestion" class="academy-check-question">
        <strong>Active Recall:</strong> {{ activeSummary.checkQuestion }}
      </p>
    </article>
    <p v-else class="academy-empty-inline">
      Sem resumo gerado para este módulo ainda. Você pode estudar pelos objetivos e links abaixo ou gerar
      um resumo na aba <strong>Resumos e Analogias</strong>.
    </p>

    <div v-if="module.objectives.length" class="academy-reading-block">
      <h4>Objetivos desta etapa</h4>
      <ul class="academy-objectives">
        <li v-for="obj in module.objectives" :key="obj">{{ obj }}</li>
      </ul>
    </div>

    <div v-if="module.resources.length" class="academy-reading-block">
      <h4>Materiais curados</h4>
      <ul class="academy-source-links">
        <li v-for="res in module.resources" :key="res.id">
          <a :href="res.url" target="_blank" rel="noopener noreferrer">{{ res.title }} ↗</a>
        </li>
      </ul>
    </div>

    <LinkedNotes kind="module" :id="module.id" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import LinkedNotes from '~/features/notes/components/LinkedNotes.vue';
import {
  SUMMARY_DEPTH_LABELS,
  formatStudyDuration,
  type StudyModule,
  type StudySummaryDepth,
} from '../academy.types';

const props = defineProps<{
  module: StudyModule;
  loggedMinutes?: number;
  averageRpe?: number | null;
}>();

const selectedDepth = ref<StudySummaryDepth>('practical');
const activeSummary = computed(() => {
  const list = props.module.summaries;
  return list.find((item) => item.depth === selectedDepth.value) ?? list[0] ?? null;
});
</script>

<style scoped>
/* o painel do Modo Estudo é escuro: o título segue a cor do texto dele */
.study-material .linked-notes {
  color: inherit;
}
</style>
