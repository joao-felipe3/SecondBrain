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
      @review="onReview"
    />

    <AcademyDeckManager
      v-else
      :track="track"
      :cards="cards"
      :generating="generatingCards"
      :saving="savingCard"
      @generate="onGenerate"
      @create="onCreate"
      @update="onUpdate"
      @remove="onRemove"
    />
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import type { StudyTrack } from '../academy.types';
import type { ReviewGrade } from '../academy-practice.types';
import { useAcademyPractice } from '../composables/useAcademyPractice';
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
  loadCards,
  loadQueue,
  generateCards,
  createCard,
  updateCard,
  removeCard,
  reviewCard,
} = useAcademyPractice();

const subTab = ref<'review' | 'deck'>(props.initialView);

async function reload() {
  await Promise.all([loadCards(props.track.id), loadQueue(props.track.id)]);
}

onMounted(() => void reload());
watch(
  () => props.track.id,
  () => void reload(),
);

async function onReview(cardId: string, grade: ReviewGrade) {
  const res = await reviewCard(props.track.id, cardId, grade);
  if (res) emit('practice-changed');
}

async function onGenerate(moduleId: string, count: number) {
  const res = await generateCards(props.track.id, moduleId, count);
  if (res) emit('practice-changed');
}

async function onCreate(payload: { front: string; back: string; moduleId: string | null }) {
  const res = await createCard(props.track.id, payload);
  if (res) emit('practice-changed');
}

async function onUpdate(cardId: string, payload: { front: string; back: string }) {
  const res = await updateCard(props.track.id, cardId, payload);
  if (res) emit('practice-changed');
}

async function onRemove(cardId: string) {
  const res = await removeCard(props.track.id, cardId);
  if (res) emit('practice-changed');
}
</script>
