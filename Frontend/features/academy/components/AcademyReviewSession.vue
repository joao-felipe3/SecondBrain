<template>
  <div class="academy-review-stage">
    <div v-if="!currentCard" class="academy-empty-inline academy-review-done">
      <strong>Nada para revisar agora 🎉</strong>
      <p v-if="nextDueHint">Próxima revisão prevista: {{ nextDueHint }}.</p>
      <p v-else>Gere ou adicione flashcards na aba <strong>Baralho</strong> para praticar.</p>
    </div>

    <template v-else>
      <div class="academy-review-meta">
        <span
          >Restam <strong>{{ sessionCards.length }}</strong> na sessão</span
        >
        <span class="academy-badge">
          {{
            currentCard.srs.repetitions > 0
              ? `Intervalo: ${formatReviewInterval(currentCard.srs.intervalDays)}`
              : 'Cartão novo'
          }}
        </span>
      </div>

      <div class="academy-flashcard-scene">
        <div
          class="academy-flashcard"
          :class="{ 'is-flipped': revealed }"
          role="region"
          :aria-label="revealed ? 'Resposta do flashcard' : 'Pergunta do flashcard'"
        >
          <div class="academy-flashcard-face is-front">
            <span class="academy-flashcard-label">Pergunta</span>
            <p class="academy-flashcard-text">{{ currentCard.front }}</p>
          </div>
          <div class="academy-flashcard-face is-back">
            <span class="academy-flashcard-label">Resposta</span>
            <p class="academy-flashcard-text">{{ currentCard.back }}</p>
          </div>
        </div>
      </div>

      <!-- só com a resposta à vista: o nome da nota pode entregá-la -->
      <AcademyCardOrigin v-if="revealed" :key="currentCard.id" :note-id="currentCard.noteId" />

      <div v-if="!revealed" class="academy-review-actions">
        <button type="button" class="academy-btn primary" @click="revealed = true">
          Mostrar resposta <kbd>Espaço</kbd>
        </button>
      </div>

      <div v-else class="academy-grade-grid" role="group" aria-label="Avaliar lembrança">
        <button
          v-for="(grade, idx) in REVIEW_GRADES"
          :key="grade"
          type="button"
          class="academy-grade-btn"
          :class="`is-${grade}`"
          :disabled="reviewing"
          @click="rate(grade)"
        >
          <strong>{{ REVIEW_GRADE_LABELS[grade] }}</strong>
          <small>{{ formatReviewInterval(currentCard.preview[grade]) }} · {{ idx + 1 }}</small>
        </button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';
import { useNotes } from '~/composables/useNotes';
import {
  REVIEW_GRADES,
  REVIEW_GRADE_LABELS,
  formatReviewInterval,
  type Flashcard,
  type FlashcardWithPreview,
  type ReviewGrade,
} from '../academy-practice.types';
import { useReviewSession } from '../composables/useAcademyDesks';
import AcademyCardOrigin from './AcademyCardOrigin.vue';

const props = defineProps<{
  queue: FlashcardWithPreview[];
  allCards: Flashcard[];
  reviewing: boolean;
}>();

const emit = defineEmits<{
  review: [cardId: string, grade: ReviewGrade];
}>();

const { sessionCards, revealed, currentCard, nextDueHint, rate } = useReviewSession(
  () => props.queue,
  () => props.allCards,
  () => props.reviewing,
  (cardId, grade) => emit('review', cardId, grade),
);

const { isOpen: notesOpen } = useNotes();
function onKeydown(event: KeyboardEvent) {
  // a nota de origem está aberta por cima
  if (notesOpen.value) return;
  const target = event.target as HTMLElement | null;
  if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
  if (!currentCard.value) return;

  if (!revealed.value && event.code === 'Space') {
    event.preventDefault();
    revealed.value = true;
    return;
  }
  if (!revealed.value) return;
  const idx = Number(event.key) - 1;
  const grade = REVIEW_GRADES[idx];
  if (grade) {
    event.preventDefault();
    rate(grade);
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));
</script>
