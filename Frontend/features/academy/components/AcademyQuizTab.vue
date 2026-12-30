<template>
  <div class="academy-tab-stack">
    <section class="academy-section" aria-labelledby="quiz-heading">
      <div class="academy-section-head">
        <div>
          <h3 id="quiz-heading">Quizzes e Drills Dinâmicos</h3>
          <p class="academy-section-sub">
            Teste o domínio prático do módulo com questões objetivas, discursivas e drills de código.
          </p>
        </div>
      </div>

      <p v-if="!track.privacy.allowAi" class="academy-notice">
        A IA está desligada nesta trilha: quizzes funcionam em modo de <strong>autoavaliação</strong>
        (questões locais com resposta-modelo).
      </p>

      <div v-if="!track.modules.length" class="academy-empty-inline">
        Adicione ou gere pelo menos um módulo no Roadmap para criar um quiz.
      </div>

      <form v-else class="academy-quiz-controls" @submit.prevent="onGenerate">
        <select v-model="selectedModuleId" class="academy-status-select" aria-label="Módulo do quiz">
          <option v-for="(mod, idx) in track.modules" :key="mod.id" :value="mod.id">
            {{ idx + 1 }}. {{ mod.title }}
          </option>
        </select>

        <label class="academy-quiz-count">
          Questões
          <input
            v-model.number="questionCount"
            type="number"
            min="3"
            max="8"
            class="academy-num-input"
          />
        </label>

        <label class="academy-check academy-web-toggle">
          <input v-model="includeCode" type="checkbox" />
          <span>Incluir drill de código</span>
        </label>

        <button
          type="submit"
          class="academy-btn primary"
          :disabled="generatingQuiz || !selectedModuleId"
        >
          {{ generatingQuiz ? 'Gerando quiz…' : '🎯 Gerar quiz' }}
        </button>
      </form>

      <p v-if="error" class="academy-alert" role="alert">{{ error }}</p>
      <p v-if="notice" class="academy-notice" role="status">{{ notice }}</p>

      <article v-if="currentQuiz" class="academy-quiz-body">
        <header class="academy-summary-head">
          <strong>{{ currentQuiz.moduleTitle }}</strong>
          <span class="academy-badge">{{ currentQuiz.source === 'ai' ? 'IA' : 'Local' }}</span>
          <span v-if="currentQuiz.status === 'graded'" class="academy-score-pill">
            {{
              currentQuiz.scorePercent !== null ? `Nota: ${currentQuiz.scorePercent}%` : 'Autoavaliação'
            }}
          </span>
        </header>

        <form @submit.prevent="onSubmit">
          <ol class="academy-question-list">
            <li v-for="(q, idx) in currentQuiz.questions" :key="q.id" class="academy-question-card">
              <div class="academy-badges">
                <span class="academy-kind-tag">{{ QUIZ_KIND_LABELS[q.kind] }}</span>
                <span
                  v-if="resultFor(q.id)"
                  class="academy-badge"
                  :class="`is-verdict-${resultFor(q.id)!.verdict}`"
                >
                  {{ QUIZ_VERDICT_LABELS[resultFor(q.id)!.verdict] }}
                  <template v-if="resultFor(q.id)!.scorePercent !== null">
                    · {{ resultFor(q.id)!.scorePercent }}%
                  </template>
                </span>
              </div>

              <p class="academy-question-prompt">
                <strong>{{ idx + 1 }}.</strong> {{ q.prompt }}
              </p>

              <fieldset
                v-if="q.kind === 'multiple-choice'"
                class="academy-mc-options"
                :disabled="isGraded"
              >
                <label v-for="(opt, optIdx) in q.options" :key="optIdx" class="academy-mc-option">
                  <input
                    v-model="draftAnswers[q.id]!.choiceIndex"
                    type="radio"
                    :name="`quiz-${currentQuiz.id}-${q.id}`"
                    :value="optIdx"
                  />
                  <span>{{ opt }}</span>
                </label>
              </fieldset>

              <div v-else-if="q.kind === 'code'" class="academy-code-wrap">
                <span class="academy-code-lang">{{ q.codeLanguage || 'code' }}</span>
                <textarea
                  v-model="draftAnswers[q.id]!.text"
                  class="academy-code-input"
                  rows="5"
                  maxlength="4000"
                  :disabled="isGraded"
                  placeholder="Escreva ou corrija o trecho aqui…"
                />
              </div>

              <textarea
                v-else
                v-model="draftAnswers[q.id]!.text"
                class="academy-short-input"
                rows="3"
                maxlength="4000"
                :disabled="isGraded"
                placeholder="Digite sua resposta…"
              />

              <div v-if="isGraded" class="academy-quiz-feedback">
                <p v-if="resultFor(q.id)?.comment">
                  <strong>Retorno:</strong> {{ resultFor(q.id)!.comment }}
                </p>
                <p
                  v-if="
                    q.kind === 'multiple-choice' &&
                    q.correctIndex !== null &&
                    q.correctIndex !== undefined
                  "
                >
                  <strong>Correta:</strong> {{ q.options[q.correctIndex] }}
                </p>
                <p v-if="q.modelAnswer"><strong>Resposta-modelo:</strong> {{ q.modelAnswer }}</p>
                <p v-if="q.explanation" class="academy-module-summary">{{ q.explanation }}</p>
              </div>
            </li>
          </ol>

          <button v-if="!isGraded" type="submit" class="academy-btn primary" :disabled="submittingQuiz">
            {{ submittingQuiz ? 'Corrigindo…' : 'Corrigir' }}
          </button>
        </form>
      </article>
    </section>

    <section v-if="quizzes.length" class="academy-section" aria-labelledby="quiz-history-heading">
      <h4 id="quiz-history-heading">Tentativas recentes</h4>
      <ul class="academy-deck-list">
        <li v-for="item in quizzes" :key="item.id" class="academy-deck-card">
          <div class="academy-deck-card-copy">
            <strong>{{ item.moduleTitle }}</strong>
            <small class="academy-module-summary">
              {{ item.questions.length }} questões ·
              {{
                item.status === 'graded'
                  ? item.scorePercent !== null
                    ? `Nota ${item.scorePercent}%`
                    : 'Autoavaliação'
                  : 'Em aberto'
              }}
            </small>
          </div>
          <div class="academy-deck-card-actions">
            <button type="button" class="academy-chip" @click="openQuiz(track.id, item.id)">
              Abrir
            </button>
            <button
              type="button"
              class="academy-icon-btn danger"
              aria-label="Excluir quiz"
              @click="onDeleteQuiz(item.id)"
            >
              ✕
            </button>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import type { StudyTrack } from '../academy.types';
import {
  QUIZ_KIND_LABELS,
  QUIZ_VERDICT_LABELS,
  type QuizResult,
  type StudyQuiz,
} from '../academy-practice.types';
import { useAcademyPractice } from '../composables/useAcademyPractice';

const props = defineProps<{
  track: StudyTrack;
}>();

const emit = defineEmits<{
  'practice-changed': [];
}>();

const {
  quizzes,
  currentQuiz,
  generatingQuiz,
  submittingQuiz,
  notice,
  error,
  loadQuizzes,
  generateQuiz,
  submitQuiz,
  openQuiz,
  removeQuiz,
} = useAcademyPractice();

const selectedModuleId = ref(props.track.modules[0]?.id ?? '');
const questionCount = ref(5);
const includeCode = ref(false);
const draftAnswers = reactive<Record<string, { choiceIndex: number | null; text: string }>>({});

const isGraded = computed(() => currentQuiz.value?.status === 'graded');

function syncDrafts(quiz: StudyQuiz | null) {
  for (const key of Object.keys(draftAnswers)) delete draftAnswers[key];
  if (!quiz) return;
  for (const q of quiz.questions) {
    const saved = quiz.answers.find((ans) => ans.questionId === q.id);
    draftAnswers[q.id] = {
      choiceIndex: saved?.choiceIndex ?? null,
      text: saved?.text ?? '',
    };
  }
}

watch(currentQuiz, (quiz) => syncDrafts(quiz));
watch(
  () => props.track.id,
  () => {
    selectedModuleId.value = props.track.modules[0]?.id ?? '';
    currentQuiz.value = null;
    void loadQuizzes(props.track.id);
  },
);
onMounted(() => void loadQuizzes(props.track.id));

function resultFor(questionId: string): QuizResult | undefined {
  return currentQuiz.value?.results.find((item) => item.questionId === questionId);
}

async function onGenerate() {
  if (!selectedModuleId.value) return;
  const count = Math.max(3, Math.min(8, Math.round(Number(questionCount.value) || 5)));
  const res = await generateQuiz(props.track.id, {
    moduleId: selectedModuleId.value,
    count,
    includeCode: includeCode.value,
  });
  if (res) emit('practice-changed');
}

async function onSubmit() {
  if (!currentQuiz.value) return;
  const answers = currentQuiz.value.questions.map((q) => ({
    questionId: q.id,
    choiceIndex: draftAnswers[q.id]?.choiceIndex ?? null,
    text: draftAnswers[q.id]?.text ?? '',
  }));
  const res = await submitQuiz(props.track.id, currentQuiz.value.id, { answers });
  if (res) emit('practice-changed');
}

async function onDeleteQuiz(quizId: string) {
  const res = await removeQuiz(props.track.id, quizId);
  if (res) emit('practice-changed');
}
</script>
