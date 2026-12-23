<template>
  <v-dialog
    v-model="isOpen"
    max-width="820"
    persistent
    scrim="rgba(8, 4, 2, 0.6)"
    :content-class="['planner-dialog-content', { 'is-tall': phase === 2 || materialsStep }]"
  >
    <div class="pl" role="dialog" aria-label="Planejamento com IA">
      <ScrollPanel title="Planejamento com IA" :subtitle="projectName" @close="handleClose">
        <ol class="pl-steps" aria-label="Etapas do planejamento">
          <li
            v-for="(label, index) in STEPS"
            :key="label"
            class="pl-step"
            :class="{ 'is-current': index === stepIndex, 'is-done': index < stepIndex }"
            :aria-current="index === stepIndex ? 'step' : undefined"
          >
            <span class="pl-step-seal" aria-hidden="true">{{
              index < stepIndex ? '✓' : index + 1
            }}</span>
            <span>{{ label }}</span>
          </li>
        </ol>

        <div v-if="showError" class="pl-note is-error" role="alert">
          <span>{{ errorMessage }}</span>
          <button
            type="button"
            class="pl-note-close"
            aria-label="Fechar aviso"
            @click="showError = false"
          >
            ✕
          </button>
        </div>

        <!-- A espera ocupa o lugar da etapa: aparece sem rolar a folha e não deixa pedir duas vezes -->
        <div v-if="loading" class="pl-waiting" role="status" data-testid="planner-waiting">
          <span class="pl-waiting-seal" aria-hidden="true">✒️</span>
          <p>{{ loadingMessage }}</p>
        </div>

        <!-- 1. materiais (opcional): vêm antes das perguntas porque direcionam o que a IA pergunta -->
        <section v-else-if="phase === 1 && materialsStep" data-testid="materials-step">
          <p class="pl-lead">
            Tem PDFs de aula, provas antigas ou anotações sobre este projeto? Envie agora: a IA lê o
            texto e faz perguntas melhores, e depois monta o plano em cima do que eles cobram.
          </p>
          <ProjectMaterialsPanel :project-id="projectId" />
        </section>

        <!-- 2. perguntas, uma por vez -->
        <section v-else-if="phase === 1 && questions.length > 0">
          <div class="pl-progress">
            <span>Pergunta {{ currentQuestionIndex + 1 }} de {{ questions.length }}</span>
            <span class="pl-marks" aria-hidden="true">
              <i
                v-for="(_, index) in questions"
                :key="index"
                :class="{ 'is-filled': index <= currentQuestionIndex }"
              />
            </span>
          </div>

          <label class="pl-question" for="planner-answer">{{ questions[currentQuestionIndex] }}</label>

          <!-- a resposta é sempre editável, com ou sem sugestão da IA -->
          <textarea
            id="planner-answer"
            v-model="currentAnswer"
            class="pl-answer"
            rows="5"
            placeholder="Escreva sua resposta ou peça uma sugestão à IA…"
            @input="onAnswerInput"
          />

          <div class="pl-suggest">
            <button
              type="button"
              class="pl-link"
              :disabled="suggesting"
              data-test="suggest-answer"
              @click="suggestWithAi"
            >
              {{ suggestLabel }}
            </button>
            <span v-if="aiFilled && !answerEdited" class="pl-hint" data-test="ai-filled-hint">
              Sugerido pela IA — edite à vontade
            </span>
          </div>

          <!-- já existe texto na resposta: a sugestão não sobrescreve, o usuário escolhe -->
          <div v-if="pendingSuggestion" class="pl-note" data-test="pending-suggestion">
            <div>
              <strong>Sugestão da IA</strong>
              <p>{{ pendingSuggestion }}</p>
              <div class="pl-note-actions">
                <button type="button" class="pl-btn" @click="usePendingSuggestion">
                  Substituir minha resposta
                </button>
                <button type="button" class="pl-link" @click="pendingSuggestion = ''">Descartar</button>
              </div>
            </div>
          </div>

          <div v-if="suggestionError" class="pl-note is-error" role="alert" data-test="suggestion-error">
            <span>{{ suggestionError }}</span>
            <button
              type="button"
              class="pl-note-close"
              aria-label="Fechar aviso"
              @click="clearSuggestionError"
            >
              ✕
            </button>
          </div>

          <MaterialsUsedBadge :used="questionsMaterials" class="pl-materials" />
        </section>

        <p v-else-if="phase === 1" class="pl-lead" data-testid="questions-failed">
          As perguntas não chegaram. Você pode pedir de novo.
        </p>

        <!-- 3. o objetivo pronto, para conferir -->
        <section v-else-if="smartObjective">
          <SmartObjectiveSheet :objective="smartObjective" :reality="smartReality" />
          <p class="pl-next">Próximo passo: gerar a WBS, na página da WBS do livro.</p>
        </section>

        <template #footer>
          <button type="button" class="pl-link" @click="handleClose">Cancelar</button>
          <template v-if="!loading">
            <button
              v-if="phase === 1 && materialsStep"
              type="button"
              class="pl-btn pl-btn--main"
              data-testid="materials-continue"
              @click="startQuestions"
            >
              Continuar
            </button>
            <template v-else-if="phase === 1 && questions.length > 0">
              <button
                v-if="currentQuestionIndex > 0"
                type="button"
                class="pl-link"
                @click="previousQuestion"
              >
                Anterior
              </button>
              <button
                type="button"
                class="pl-btn pl-btn--main"
                :disabled="!currentAnswer.trim()"
                @click="isLastQuestion ? finishQuestions() : nextQuestion()"
              >
                {{ isLastQuestion ? 'Gerar Objetivo SMART' : 'Próxima' }}
              </button>
            </template>
            <button
              v-else-if="phase === 1"
              type="button"
              class="pl-btn pl-btn--main"
              @click="startQuestions"
            >
              Tentar de novo
            </button>
            <button v-else type="button" class="pl-btn pl-btn--main" @click="saveAndClose">
              Salvar SMART
            </button>
          </template>
        </template>
      </ScrollPanel>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';
import SmartObjectiveSheet from '~/features/projects/components/SmartObjectiveSheet.vue';
import MaterialsUsedBadge from '~/features/projects/components/MaterialsUsedBadge.vue';
import ProjectMaterialsPanel from '~/features/projects/components/ProjectMaterialsPanel.vue';
import {
  useProjectPlanner,
  type SmartObjective,
} from '~/features/projects/composables/useProjectPlanner';

// o compilador do Vue só resolve tipos importados por caminho relativo: a forma das props fica aqui (igual a PlannerProps)
interface Props {
  modelValue: boolean;
  projectId: string;
  projectName: string;
  projectDescription: string;
  shortTermGoal?: string;
  midTermGoal?: string;
  longTermGoal?: string;
}

interface Emits {
  (e: 'update:modelValue', value: boolean): void;
  (e: 'objective-generated', objective: SmartObjective): void;
}

const props = defineProps<Props>();
const emit = defineEmits<Emits>();

// O planejamento (fases, chamadas ao servidor, avisos e fechamento) fica em useProjectPlanner; aqui só se desenha.
const {
  phase,
  materialsStep,
  questionsMaterials,
  startQuestions,
  loading,
  loadingMessage,
  questions,
  currentQuestionIndex,
  currentAnswer,
  answerEdited,
  aiFilled,
  pendingSuggestion,
  suggesting,
  suggestionError,
  clearSuggestionError,
  onAnswerInput,
  suggestWithAi,
  usePendingSuggestion,
  previousQuestion,
  nextQuestion,
  finishQuestions,
  smartObjective,
  smartReality,
  showError,
  errorMessage,
  isOpen,
  saveAndClose,
  handleClose,
} = useProjectPlanner(props, emit);

const STEPS = ['Materiais', 'Perguntas', 'Objetivo SMART'];
const stepIndex = computed(() => (phase.value === 2 ? 2 : materialsStep.value ? 0 : 1));

const isLastQuestion = computed(() => currentQuestionIndex.value >= questions.value.length - 1);
const suggestLabel = computed(() => {
  if (suggesting.value) return 'Pedindo uma sugestão…';
  return currentAnswer.value.trim() ? 'Sugerir outra resposta com IA' : 'Sugerir resposta com IA';
});
</script>

<style>
/* o diálogo é teleportado: o tamanho da folha vem de uma regra sem escopo */
.planner-dialog-content {
  height: min(92dvh, 680px);
  overflow: visible !important;
  box-shadow: none !important;
  background: transparent !important;
}

/* materiais e objetivo pronto têm mais o que ler */
.planner-dialog-content.is-tall {
  height: min(92dvh, 860px);
}

@media (max-width: 600px) {
  .planner-dialog-content,
  .planner-dialog-content.is-tall {
    margin: 8px !important;
    max-width: calc(100vw - 16px) !important;
    height: calc(100dvh - 16px);
  }
}
</style>

<style scoped src="./ProjectPlannerDialog.css"></style>
