<template>
  <section class="academy-section" aria-labelledby="summary-heading">
    <div class="academy-section-head">
      <div>
        <h3 id="summary-heading">Resumos executivos e analogias</h3>
        <p class="academy-section-sub">
          Alterne entre explicação simples (ELI10), prática ou aprofundada para o módulo escolhido.
        </p>
      </div>

      <select
        v-if="track.modules.length"
        class="academy-status-select"
        aria-label="Módulo para resumo"
        :value="selectedModule?.id ?? ''"
        @change="$emit('select-module', ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="(mod, idx) in track.modules" :key="mod.id" :value="mod.id">
          {{ idx + 1 }}. {{ mod.title }}
        </option>
      </select>
    </div>

    <p v-if="!selectedModule" class="academy-empty-inline">
      Adicione ou gere um módulo no Roadmap para gerar resumos e analogias.
    </p>

    <template v-else>
      <div class="academy-depth-bar" role="group" aria-label="Nível de profundidade">
        <button
          v-for="depth in DEPTHS"
          :key="depth"
          type="button"
          class="academy-chip"
          :class="{ 'is-active': selectedDepth === depth }"
          @click="selectedDepth = depth"
        >
          {{ SUMMARY_DEPTH_LABELS[depth] }}
          <span v-if="hasSummary(depth)" aria-hidden="true"> · ✓</span>
        </button>

        <button
          type="button"
          class="academy-btn primary"
          :disabled="summarizing"
          @click="$emit('generate', selectedModule.id, selectedDepth)"
        >
          {{
            summarizing
              ? 'Gerando explicação…'
              : activeSummary
                ? '↻ Regerar explicação'
                : '💡 Gerar explicação'
          }}
        </button>
      </div>

      <p v-if="summaryNotice" class="academy-notice" role="status">
        {{ summaryNotice }}
      </p>

      <div v-if="!activeSummary" class="academy-empty-inline">
        Ainda não há resumo no nível <strong>{{ SUMMARY_DEPTH_LABELS[selectedDepth] }}</strong> para
        <strong>{{ selectedModule.title }}</strong
        >. Clique em <strong>Gerar explicação</strong>.
      </div>

      <article v-else class="academy-summary-card">
        <header class="academy-summary-head">
          <span class="academy-kind-tag">{{ SUMMARY_DEPTH_LABELS[activeSummary.depth] }}</span>
          <span class="academy-badge">
            {{ activeSummary.source === 'ai' ? 'Gerado pelo Tutor de IA' : 'Gerado no modo local' }}
          </span>
        </header>

        <div class="academy-summary-body">{{ activeSummary.summary }}</div>

        <blockquote v-if="activeSummary.analogy" class="academy-analogy-box">
          <strong>Analogia para fixar</strong>
          <p>{{ activeSummary.analogy }}</p>
        </blockquote>

        <div v-if="activeSummary.keyPoints.length" class="academy-keypoints">
          <h4>Pontos-chave</h4>
          <ul class="academy-objectives">
            <li v-for="point in activeSummary.keyPoints" :key="point">{{ point }}</li>
          </ul>
        </div>

        <div v-if="activeSummary.checkQuestion" class="academy-check-question">
          <strong>Checagem rápida (Active Recall)</strong>
          <p>{{ activeSummary.checkQuestion }}</p>
        </div>
      </article>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  SUMMARY_DEPTH_LABELS,
  type StudyModule,
  type StudySummaryDepth,
  type StudyTrack,
} from '../academy.types';

const DEPTHS: readonly StudySummaryDepth[] = ['eli10', 'practical', 'deep'];

const props = defineProps<{
  track: StudyTrack;
  selectedModule: StudyModule | null;
  summarizing: boolean;
  summaryNotice: string | null;
}>();

defineEmits<{
  'select-module': [moduleId: string];
  generate: [moduleId: string, depth: StudySummaryDepth];
}>();

const selectedDepth = ref<StudySummaryDepth>('practical');

function hasSummary(depth: StudySummaryDepth): boolean {
  return Boolean(props.selectedModule?.summaries.some((item) => item.depth === depth));
}

const activeSummary = computed(
  () => props.selectedModule?.summaries.find((item) => item.depth === selectedDepth.value) ?? null,
);
</script>
