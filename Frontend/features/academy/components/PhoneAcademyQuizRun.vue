<!-- Um quiz aberto no celular, uma questão por vez; depois de corrigido, a mesma volta com o retorno de cada uma. -->
<template>
  <PhoneAcademyPage
    ref="page"
    :title="moduleNumber ? `Quiz do módulo ${moduleNumber}` : 'Quiz'"
    :sub="quiz.moduleTitle"
    art="quill"
    back-label="Voltar aos quizzes"
    @close="$emit('close')"
  >
    <div class="pips" aria-hidden="true">
      <i
        v-for="(item, i) in quiz.questions"
        :key="item.id"
        :class="[`is-${markOf(item)}`, { 'is-now': i === index }]"
      />
    </div>

    <p v-if="error" class="lf-notice is-error" role="alert">{{ error }}</p>
    <p v-else-if="notice && index === 0" class="lf-notice" role="status">{{ notice }}</p>

    <div v-if="graded && index === 0" class="lf-box">
      <PhoneAcademyMedal name="owl" />
      <div>
        <strong>{{ quiz.scorePercent == null ? 'Autoavaliação' : `Nota ${quiz.scorePercent}%` }}</strong>
        <p class="lf-small">{{ resultText }}</p>
      </div>
    </div>

    <header class="question-head">
      <h3>Questão {{ index + 1 }}</h3>
      <span v-if="result" class="verdict" :class="`is-${result.verdict}`">
        {{ QUIZ_VERDICT_LABELS[result.verdict]
        }}<template v-if="result.scorePercent !== null"> · {{ result.scorePercent }}%</template>
      </span>
      <span v-else class="lf-small">
        {{ index + 1 }} de {{ quiz.questions.length }} · {{ QUIZ_KIND_LABELS[question.kind] }}
      </span>
    </header>
    <p :id="`prompt-${question.id}`" class="prompt">{{ question.prompt }}</p>

    <div
      v-if="question.kind === 'multiple-choice'"
      class="options"
      role="radiogroup"
      :aria-labelledby="`prompt-${question.id}`"
    >
      <label
        v-for="(option, i) in question.options"
        :key="i"
        :class="{
          'is-picked': draft.choiceIndex === i,
          'is-right': graded && question.correctIndex === i,
        }"
      >
        <input
          type="radio"
          :name="`quiz-${quiz.id}-${question.id}`"
          :checked="draft.choiceIndex === i"
          :disabled="graded"
          @change="$emit('answer', question.id, { ...draft, choiceIndex: i })"
        />
        <i aria-hidden="true">{{ graded && question.correctIndex === i ? '✓' : LETTERS[i] }}</i>
        <span>{{ option }}</span>
      </label>
    </div>
    <template v-else>
      <span v-if="question.kind === 'code'" class="lf-small">{{
        question.codeLanguage || 'código'
      }}</span>
      <textarea
        class="lf-input answer"
        :class="{ 'is-code': question.kind === 'code' }"
        maxlength="4000"
        :aria-labelledby="`prompt-${question.id}`"
        :value="draft.text"
        :disabled="graded"
        :spellcheck="question.kind !== 'code'"
        :placeholder="question.kind === 'code' ? 'Escreva o trecho aqui' : 'Escreva a sua resposta'"
        @input="
          $emit('answer', question.id, {
            ...draft,
            text: ($event.target as HTMLTextAreaElement).value,
          })
        "
      />
    </template>

    <div v-if="graded" class="feedback">
      <p v-if="result?.comment"><strong>Retorno</strong>{{ result.comment }}</p>
      <p v-if="question.modelAnswer"><strong>Resposta-modelo</strong>{{ question.modelAnswer }}</p>
      <p v-if="question.explanation"><strong>Por quê</strong>{{ question.explanation }}</p>
    </div>

    <button v-else type="button" class="lf-box to-room" @click="$emit('practice')">
      <PhoneAcademyMedal name="quill" />
      <span>
        <strong>Levar para a sala de prática</strong>
        <span class="lf-small">As mesmas questões, no cenário de treino</span>
      </span>
      <b aria-hidden="true">›</b>
    </button>

    <template #foot>
      <p v-if="last && !graded && missing" class="lf-small lf-center">
        {{ missing === 1 ? 'Falta 1 resposta.' : `Faltam ${missing} respostas.` }}
        Você pode corrigir assim mesmo.
      </p>
      <div class="lf-row">
        <button type="button" class="lf-plain is-wide" :disabled="index === 0" @click="index -= 1">
          ‹ Anterior
        </button>
        <button v-if="!last" type="button" class="lf-go" @click="index += 1">Próxima ›</button>
        <button v-else-if="graded" type="button" class="lf-go" @click="$emit('close')">Concluir</button>
        <button v-else type="button" class="lf-go" :disabled="submitting" @click="$emit('submit')">
          {{ submitting ? 'Corrigindo…' : 'Corrigir' }}
        </button>
      </div>
    </template>
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  QUIZ_KIND_LABELS,
  QUIZ_VERDICT_LABELS,
  type QuizDraft,
  type QuizQuestion,
  type StudyQuiz,
} from '../academy-practice.types';
import { isAnswered } from '../composables/useAcademyDesks';
import PhoneAcademyMedal from './PhoneAcademyMedal.vue';
import PhoneAcademyPage from './PhoneAcademyPage.vue';

const LETTERS = 'ABCDEFGH';

const props = defineProps<{
  quiz: StudyQuiz;
  drafts: Record<string, QuizDraft>;
  /** 0 quando o módulo do quiz não está mais no roteiro */
  moduleNumber: number;
  submitting: boolean;
  notice: string | null;
  error: string | null;
}>();
defineEmits<{
  answer: [questionId: string, draft: QuizDraft];
  submit: [];
  practice: [];
  close: [];
}>();

const graded = computed(() => props.quiz.status === 'graded');
/** um quiz em aberto continua na primeira questão sem resposta */
const firstOpen = props.quiz.questions.findIndex((item) => !isAnswered(props.drafts[item.id]));
const index = ref(graded.value ? 0 : Math.max(0, firstOpen));
const last = computed(() => index.value >= props.quiz.questions.length - 1);
const question = computed(() => props.quiz.questions[index.value]!);
const draft = computed(() => props.drafts[question.value.id] ?? { choiceIndex: null, text: '' });
const missing = computed(
  () => props.quiz.questions.filter((item) => !isAnswered(props.drafts[item.id])).length,
);

const verdictOf = (id: string) => props.quiz.results.find((item) => item.questionId === id);
const result = computed(() => (graded.value ? verdictOf(question.value.id) : undefined));

function markOf(item: QuizQuestion): string {
  if (graded.value) return verdictOf(item.id)?.verdict ?? 'self-check';
  return isAnswered(props.drafts[item.id]) ? 'answered' : 'empty';
}

const resultText = computed(() => {
  const right = props.quiz.results.filter((item) => item.verdict === 'correct').length;
  if (props.quiz.scorePercent == null) return 'Compare cada resposta com a resposta-modelo.';
  const total = props.quiz.questions.length;
  return `${right} de ${total} ${right === 1 ? 'certa' : 'certas'}. O retorno está em cada questão.`;
});

const page = ref<InstanceType<typeof PhoneAcademyPage> | null>(null);
watch(index, () => page.value?.scrollToTop());
// corrigido o quiz, o retorno é lido desde a primeira questão
watch(graded, (done) => done && (index.value = 0));
</script>

<style scoped src="./PhoneAcademyQuizRun.css"></style>
