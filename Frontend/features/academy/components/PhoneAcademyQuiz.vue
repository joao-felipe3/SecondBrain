<!-- Os quizzes da trilha no celular: montar um novo e voltar aos que já foram feitos. -->
<template>
  <PhoneAcademyQuizRun
    v-if="running && currentQuiz"
    :quiz="currentQuiz"
    :drafts="draftAnswers"
    :module-number="numberOf(currentQuiz.moduleId)"
    :submitting="submittingQuiz"
    :notice="notice"
    :error="error"
    @answer="(id, draft) => (draftAnswers[id] = draft)"
    @submit="submit"
    @practice="practicing = true"
    @close="running = false"
  />

  <PhoneAcademyPage v-else title="Quizzes" :sub="sub" art="quill" @close="$emit('close')">
    <p v-if="error" class="lf-notice is-error" role="alert">{{ error }}</p>

    <div v-if="!track.modules.length" class="lf-blank">
      <PhoneAcademyMedal name="quill" />
      <p>
        <strong>Falta o que perguntar</strong>
        O quiz sai de um módulo. Monte o roteiro primeiro e volte aqui.
      </p>
    </div>

    <form v-else class="new-quiz" @submit.prevent="start">
      <h3 class="lf-heading">Novo quiz</h3>
      <PhoneAcademyModuleStep
        :modules="track.modules"
        :selected-id="selectedModuleId"
        @select="selectModule"
      />
      <div class="lf-row">
        <PhoneAcademyCount
          v-model="questionCount"
          label="Questões"
          :min="QUIZ_SIZE.min"
          :max="QUIZ_SIZE.max"
        />
        <label class="switch">
          Com código
          <input v-model="includeCode" type="checkbox" role="switch" />
        </label>
      </div>
      <p v-if="!track.privacy.allowAi" class="lf-small">
        A IA está desligada nesta trilha: as questões são locais, e você mesmo confere as respostas.
      </p>
      <button type="submit" class="lf-go" :disabled="generatingQuiz || !selectedModuleId">
        {{ generatingQuiz ? 'Escrevendo as questões…' : 'Gerar quiz' }}
      </button>
    </form>

    <template v-if="quizzes.length">
      <h3 class="lf-heading tries">
        Tentativas<small v-if="average != null">média {{ average }}%</small>
      </h3>
      <ul class="lf-list">
        <li v-for="item in quizzes" :key="item.id">
          <button type="button" class="lf-item try" @click="open(item.id)">
            <span class="score" :class="`is-${toneOf(item)}`" aria-hidden="true">{{
              scoreOf(item)
            }}</span>
            <span>
              <strong>{{ item.moduleTitle }}</strong>
              <span class="lf-small">{{ item.questions.length }} questões · {{ stateOf(item) }}</span>
            </span>
          </button>
          <button
            type="button"
            class="lf-icon"
            :aria-label="`Excluir o quiz de ${item.moduleTitle}`"
            @click="remove(item)"
          >
            <Trash2 :size="17" />
          </button>
        </li>
      </ul>
    </template>
  </PhoneAcademyPage>

  <Teleport to="body">
    <AcademyPracticeMode
      v-if="practicing && currentQuiz"
      :quiz="currentQuiz"
      :drafts="draftAnswers"
      :module="track.modules.find((mod) => mod.id === currentQuiz!.moduleId)"
      :submitting="submittingQuiz"
      :error="error"
      @submit="submit"
      @close="practicing = false"
    />
  </Teleport>
</template>

<script setup lang="ts">
import { Trash2 } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import type { StudyTrack } from '../academy.types';
import type { StudyQuiz } from '../academy-practice.types';
import { QUIZ_SIZE, useQuizDesk } from '../composables/useAcademyDesks';
import AcademyPracticeMode from './AcademyPracticeMode.vue';
import PhoneAcademyCount from './PhoneAcademyCount.vue';
import PhoneAcademyMedal from './PhoneAcademyMedal.vue';
import PhoneAcademyModuleStep from './PhoneAcademyModuleStep.vue';
import PhoneAcademyPage from './PhoneAcademyPage.vue';
import PhoneAcademyQuizRun from './PhoneAcademyQuizRun.vue';

const props = defineProps<{ track: StudyTrack; firstModuleId: string }>();
const emit = defineEmits<{
  close: [];
  'select-module': [moduleId: string];
  'practice-changed': [];
}>();

const {
  quizzes,
  currentQuiz,
  generatingQuiz,
  submittingQuiz,
  notice,
  error,
  openQuiz,
  selectedModuleId,
  questionCount,
  includeCode,
  draftAnswers,
  practicing,
  generate,
  submit,
  discard,
} = useQuizDesk(
  () => props.track,
  () => emit('practice-changed'),
  props.firstModuleId,
);

const running = ref(false);
const numberOf = (moduleId: string) => props.track.modules.findIndex((mod) => mod.id === moduleId) + 1;

function selectModule(moduleId: string) {
  selectedModuleId.value = moduleId;
  emit('select-module', moduleId);
}

async function start() {
  running.value = Boolean(await generate());
}

async function open(quizId: string) {
  // o quiz que já está aberto guarda as respostas ainda não enviadas
  if (currentQuiz.value?.id !== quizId) {
    notice.value = null;
    await openQuiz(props.track.id, quizId);
  }
  running.value = currentQuiz.value?.id === quizId;
}

async function remove(quiz: StudyQuiz) {
  const ok = await askConfirm({
    title: 'Excluir o quiz?',
    message: `O quiz de "${quiz.moduleTitle}" é apagado com as respostas e a nota dele.`,
    confirmText: 'Excluir',
    danger: true,
  });
  if (ok) await discard(quiz.id);
}

// ---------- as tentativas ----------
const scores = computed(() =>
  quizzes.value.map((quiz) => quiz.scorePercent).filter((score) => score != null),
);
const average = computed(() =>
  scores.value.length
    ? Math.round(scores.value.reduce((sum, score) => sum + score, 0) / scores.value.length)
    : null,
);
const sub = computed(() =>
  scores.value.length ? `Último: ${scores.value[0]}%` : 'Teste o que você sabe',
);

const scoreOf = (quiz: StudyQuiz) => {
  if (quiz.status !== 'graded') return '…';
  return quiz.scorePercent == null ? '✓' : `${quiz.scorePercent}%`;
};
const stateOf = (quiz: StudyQuiz) => {
  if (quiz.status !== 'graded') return 'em aberto';
  return quiz.scorePercent == null ? 'autoavaliação' : `nota ${quiz.scorePercent}%`;
};
const toneOf = (quiz: StudyQuiz) => {
  if (quiz.status !== 'graded' || quiz.scorePercent == null) return 'open';
  if (quiz.scorePercent >= 75) return 'good';
  return quiz.scorePercent >= 50 ? 'fair' : 'low';
};
</script>

<style scoped>
.new-quiz {
  display: grid;
  gap: 11px;
}

.switch {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: space-between;
  min-height: 46px;
  padding: 0 11px 0 12px;
  border: 1.25px solid #a67e48;
  border-radius: 10px;
  background: #fffaf0aa;
  font-size: 0.83rem;
}

.switch input {
  position: relative;
  flex: none;
  width: 44px;
  height: 25px;
  margin: 0;
  border-radius: 13px;
  appearance: none;
  background: #c9ad7b;
  box-shadow: inset 0 1px 3px #0005;
}

.switch input::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 19px;
  height: 19px;
  border-radius: 50%;
  background: #fff8e6;
  box-shadow: 0 1px 3px #0006;
  transition: transform 0.15s ease;
}

.switch input:checked {
  background: #3f8457;
}

.switch input:checked::after {
  transform: translateX(19px);
}

.switch:focus-within {
  outline: 3px solid #b0451f;
}

.tries {
  margin-top: 5px !important;
}

.try {
  display: flex;
  align-items: center;
  gap: 11px;
  min-height: 48px;
}

.score {
  display: grid;
  flex: none;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: radial-gradient(circle at 40% 30%, var(--light), var(--dark));
  box-shadow:
    inset 0 0 0 3px #0000,
    inset 0 0 0 4.2px #ffffff55,
    0 2px 4px #46280a77;
  color: #fff;
  font-size: 0.75rem;
  font-weight: 700;
}

.score.is-good {
  --light: #4f9c6b;
  --dark: #2b6b45;
}

.score.is-fair {
  --light: #a8752a;
  --dark: #6f4710;
}

.score.is-low {
  --light: #b8402c;
  --dark: #7d1d10;
}

.score.is-open {
  --light: #94774b;
  --dark: #5f471f;
}
</style>
