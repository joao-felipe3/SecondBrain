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

      <form v-else class="academy-quiz-controls" @submit.prevent="generate">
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
          <button type="button" class="academy-chip" @click="practicing = true">
            ✦ Praticar na sala
          </button>
          <span v-if="currentQuiz.status === 'graded'" class="academy-score-pill">
            {{
              currentQuiz.scorePercent !== null ? `Nota: ${currentQuiz.scorePercent}%` : 'Autoavaliação'
            }}
          </span>
        </header>

        <form @submit.prevent="submit">
          <ol class="academy-question-list">
            <li v-for="(q, idx) in currentQuiz.questions" :key="q.id" class="academy-question-card">
              <AcademyQuizQuestion
                v-model:answer="draftAnswers[q.id]!"
                :question="q"
                :number="idx + 1"
                :name="`quiz-${currentQuiz.id}-${q.id}`"
                :graded="isGraded"
                :result="resultFor(q.id)"
              />
            </li>
          </ol>

          <button v-if="!isGraded" type="submit" class="academy-btn primary" :disabled="submittingQuiz">
            {{ submittingQuiz ? 'Corrigindo…' : 'Corrigir' }}
          </button>
        </form>
      </article>
    </section>

    <!-- no corpo da página: dentro da aba a sala ficaria presa ao cartão no celular -->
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
              @click="discard(item.id)"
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
import type { StudyTrack } from '../academy.types';
import { useQuizDesk } from '../composables/useAcademyDesks';
import AcademyPracticeMode from './AcademyPracticeMode.vue';
import AcademyQuizQuestion from './AcademyQuizQuestion.vue';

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
  openQuiz,
  selectedModuleId,
  questionCount,
  includeCode,
  draftAnswers,
  practicing,
  isGraded,
  resultFor,
  generate,
  submit,
  discard,
} = useQuizDesk(
  () => props.track,
  () => emit('practice-changed'),
);
</script>
