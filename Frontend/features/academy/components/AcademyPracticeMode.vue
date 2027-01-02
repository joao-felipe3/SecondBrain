<template>
  <div
    class="academy-study-overlay practice"
    role="dialog"
    aria-modal="true"
    aria-label="Sala de Prática"
  >
    <!-- a cena: o herói pratica um feitiço enquanto se responde -->
    <div class="study-stage" aria-hidden="true">
      <span v-if="gameOn" class="study-hero" />
    </div>

    <div class="study-module">
      <span class="study-kicker">Prática</span>
      <h2>{{ quiz.moduleTitle }}</h2>
      <p class="practice-progress" role="status">
        Pergunta {{ index + 1 }} de {{ quiz.questions.length }} ·
        <template v-if="!graded">{{ answeredCount }} respondida(s)</template>
        <template v-else-if="quiz.scorePercent !== null">Nota {{ quiz.scorePercent }}%</template>
        <template v-else>Autoavaliação</template>
      </p>
    </div>

    <form v-if="question" class="practice-card" @submit.prevent="$emit('submit')">
      <p v-if="error" class="academy-alert" role="alert">{{ error }}</p>
      <AcademyQuizQuestion
        :key="question.id"
        v-model:answer="drafts[question.id]!"
        :question="question"
        :number="index + 1"
        :name="`practice-${quiz.id}-${question.id}`"
        :graded="graded"
        :result="quiz.results.find((item) => item.questionId === question!.id)"
      />
      <div class="practice-nav">
        <button type="button" class="academy-btn" :disabled="index === 0" @click="index -= 1">
          ‹ Anterior
        </button>
        <button
          v-if="index < quiz.questions.length - 1"
          type="button"
          class="academy-btn primary"
          @click="index += 1"
        >
          Próxima ›
        </button>
        <button v-else-if="!graded" type="submit" class="academy-btn primary" :disabled="submitting">
          {{ submitting ? 'Corrigindo…' : 'Corrigir' }}
        </button>
      </div>
    </form>

    <nav class="study-bar" aria-label="Ações da prática">
      <button
        v-if="module"
        type="button"
        class="academy-btn"
        :aria-expanded="showMaterial"
        @click="showMaterial = !showMaterial"
      >
        📖 Rever material
      </button>
      <button type="button" class="academy-btn study-exit" @click="$emit('close')">✕ Sair</button>
    </nav>

    <aside v-if="showMaterial && module" class="study-panel" aria-label="Material do módulo">
      <header class="study-panel-head">
        <h3>Material do módulo</h3>
        <button type="button" class="academy-btn ghost" @click="showMaterial = false">✕ Fechar</button>
      </header>
      <AcademyStudyMaterial :module="module" />
    </aside>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { enterOwnFocusScreen, exitFocusMode } from '~/composables/ui/useFocusMode';
import { useGameOn } from '~/composables/useGameSwitch';
import { useNotes } from '~/composables/useNotes';
import type { StudyModule } from '../academy.types';
import type { QuizDraft, StudyQuiz } from '../academy-practice.types';
import AcademyQuizQuestion from './AcademyQuizQuestion.vue';
import AcademyStudyMaterial from './AcademyStudyMaterial.vue';

const props = defineProps<{
  quiz: StudyQuiz;
  drafts: Record<string, QuizDraft>;
  module?: StudyModule;
  submitting: boolean;
  error: string | null;
}>();

const emit = defineEmits<{
  submit: [];
  close: [];
}>();

const gameOn = useGameOn();
const index = ref(0);
const showMaterial = ref(false);

const graded = computed(() => props.quiz.status === 'graded');
const question = computed(() => props.quiz.questions[index.value]);
const answeredCount = computed(
  () =>
    props.quiz.questions.filter((q) => {
      const draft = props.drafts[q.id];
      return !!draft && (draft.choiceIndex !== null || !!draft.text.trim());
    }).length,
);

// corrigido o quiz, o retorno é lido desde a primeira pergunta
watch(graded, (done) => done && (index.value = 0));

const { isOpen: notesOpen } = useNotes();
function onKeydown(event: KeyboardEvent) {
  // com uma nota do módulo aberta por cima, o Esc é dela
  if (event.key !== 'Escape' || notesOpen.value) return;
  event.preventDefault();
  if (showMaterial.value) showMaterial.value = false;
  else emit('close');
}

onMounted(() => {
  enterOwnFocusScreen();
  window.addEventListener('keydown', onKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown);
  exitFocusMode();
});
</script>

<style src="./AcademyStudyScene.css"></style>
<style src="./AcademyPracticeScene.css"></style>
