<template>
  <section class="academy-section" aria-labelledby="flashcards-heading">
    <div class="academy-section-head">
      <div>
        <h3 id="flashcards-heading">Flashcards e Repetição Espaçada (SM-2)</h3>
        <p class="academy-section-sub">
          Revise no ritmo ideal: o app agenda o próximo retorno conforme sua nota.
        </p>
      </div>

      <div class="academy-inline-row" role="tablist" aria-label="Modo de flashcards">
        <button
          type="button"
          role="tab"
          class="academy-chip"
          :class="{ 'is-active': subTab === 'review' }"
          :aria-selected="subTab === 'review'"
          @click="subTab = 'review'"
        >
          Revisar hoje ({{ stats.due }})
        </button>
        <button
          type="button"
          role="tab"
          class="academy-chip"
          :class="{ 'is-active': subTab === 'deck' }"
          :aria-selected="subTab === 'deck'"
          @click="subTab = 'deck'"
        >
          Baralho ({{ stats.total }})
        </button>
      </div>
    </div>

    <div class="academy-stats-strip">
      <span
        ><strong>{{ stats.total }}</strong> cartões</span
      >
      <span
        ><strong>{{ stats.newCount }}</strong> novos</span
      >
      <span
        ><strong>{{ stats.learning }}</strong> em fixação</span
      >
      <span
        ><strong>{{ stats.mature }}</strong> maduros</span
      >
    </div>

    <p v-if="error" class="academy-alert" role="alert">{{ error }}</p>
    <p v-if="notice" class="academy-notice" role="status">{{ notice }}</p>

    <p v-if="loadingCards && !cards.length" class="academy-empty-inline" role="status">
      Carregando baralho…
    </p>

    <AcademyReviewSession
      v-else-if="subTab === 'review'"
      :queue="queue"
      :all-cards="cards"
      :reviewing="reviewing"
      @review="review"
    />

    <AcademyDeckManager
      v-else
      :track="track"
      :cards="cards"
      :generating="generatingCards"
      :saving="savingCard"
      @generate="generate"
      @create="create"
      @update="update"
      @remove="discard"
    />
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import type { StudyTrack } from '../academy.types';
import { useFlashcardDesk } from '../composables/useAcademyDesks';
import AcademyDeckManager from './AcademyDeckManager.vue';
import AcademyReviewSession from './AcademyReviewSession.vue';

const props = withDefaults(defineProps<{ track: StudyTrack; initialView?: 'review' | 'deck' }>(), {
  initialView: 'review',
});

const emit = defineEmits<{
  'practice-changed': [];
}>();

const {
  cards,
  queue,
  stats,
  loadingCards,
  generatingCards,
  reviewing,
  savingCard,
  notice,
  error,
  review,
  generate,
  create,
  update,
  discard,
} = useFlashcardDesk(
  () => props.track,
  () => emit('practice-changed'),
);

const subTab = ref<'review' | 'deck'>(props.initialView);
</script>
