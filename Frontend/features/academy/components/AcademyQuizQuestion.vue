<template>
  <div class="academy-quiz-question">
    <div class="academy-badges">
      <span class="academy-kind-tag">{{ QUIZ_KIND_LABELS[question.kind] }}</span>
      <span v-if="result" class="academy-badge" :class="`is-verdict-${result.verdict}`">
        {{ QUIZ_VERDICT_LABELS[result.verdict] }}
        <template v-if="result.scorePercent !== null">· {{ result.scorePercent }}%</template>
      </span>
    </div>

    <p class="academy-question-prompt">
      <strong>{{ number }}.</strong> {{ question.prompt }}
    </p>

    <fieldset v-if="question.kind === 'multiple-choice'" class="academy-mc-options" :disabled="graded">
      <label v-for="(opt, optIdx) in question.options" :key="optIdx" class="academy-mc-option">
        <input
          type="radio"
          :name="name"
          :value="optIdx"
          :checked="answer.choiceIndex === optIdx"
          @change="answer = { ...answer, choiceIndex: optIdx }"
        />
        <span>{{ opt }}</span>
      </label>
    </fieldset>

    <div v-else-if="question.kind === 'code'" class="academy-code-wrap">
      <span class="academy-code-lang">{{ question.codeLanguage || 'code' }}</span>
      <textarea
        v-model="text"
        class="academy-code-input"
        rows="5"
        maxlength="4000"
        :disabled="graded"
        placeholder="Escreva ou corrija o trecho aqui…"
      />
    </div>

    <textarea
      v-else
      v-model="text"
      class="academy-short-input"
      rows="3"
      maxlength="4000"
      :disabled="graded"
      placeholder="Digite sua resposta…"
    />

    <div v-if="graded" class="academy-quiz-feedback">
      <p v-if="result?.comment"><strong>Retorno:</strong> {{ result.comment }}</p>
      <p
        v-if="
          question.kind === 'multiple-choice' &&
          question.correctIndex !== null &&
          question.correctIndex !== undefined
        "
      >
        <strong>Correta:</strong> {{ question.options[question.correctIndex] }}
      </p>
      <p v-if="question.modelAnswer"><strong>Resposta-modelo:</strong> {{ question.modelAnswer }}</p>
      <p v-if="question.explanation" class="academy-module-summary">{{ question.explanation }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  QUIZ_KIND_LABELS,
  QUIZ_VERDICT_LABELS,
  type QuizDraft,
  type QuizQuestion,
  type QuizResult,
} from '../academy-practice.types';

defineProps<{
  question: QuizQuestion;
  number: number;
  name: string;
  graded: boolean;
  result?: QuizResult;
}>();

const answer = defineModel<QuizDraft>('answer', { required: true });

const text = computed({
  get: () => answer.value.text,
  set: (value: string) => (answer.value = { ...answer.value, text: value }),
});
</script>
