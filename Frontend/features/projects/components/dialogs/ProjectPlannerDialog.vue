<template>
  <v-dialog v-model="isOpen" width="800" max-height="90vh" persistent>
    <v-card>
      <v-card-title class="d-flex align-center justify-space-between">
        <span>🤖 Planejamento com IA - {{ phaseTitle }}</span>
        <v-btn icon="mdi-close" variant="text" @click="handleClose" />
      </v-card-title>

      <v-card-text class="pa-6">
        <v-alert
          v-if="showError"
          type="error"
          variant="tonal"
          class="mb-4"
          closable
          @click:close="showError = false"
        >
          {{ errorMessage }}
        </v-alert>

        <!-- Fase 1: Perguntas Catchball (uma por vez) -->
        <div v-if="phase === 1">
          <div v-if="questions.length > 0">
            <!-- Indicador de progresso -->
            <v-progress-linear
              :model-value="((currentQuestionIndex + 1) / questions.length) * 100"
              color="primary"
              height="6"
              class="mb-4"
            />
            <p class="text-caption text-medium-emphasis mb-4">
              Pergunta {{ currentQuestionIndex + 1 }} de {{ questions.length }}
            </p>

            <!-- Pergunta atual -->
            <div class="mb-4">
              <p class="font-weight-medium text-body-1 mb-3">
                {{ currentQuestionIndex + 1 }}. {{ questions[currentQuestionIndex] }}
              </p>

              <!-- Campo de resposta: sempre editável, com ou sem sugestão da IA -->
              <v-textarea
                v-model="currentAnswer"
                label="Sua resposta"
                placeholder="Digite sua resposta ou peça uma sugestão à IA..."
                variant="outlined"
                rows="4"
                auto-grow
                hide-details
                class="mb-3"
                @input="onAnswerInput"
              />

              <!-- Sugestão da IA: só quando o usuário pede -->
              <div class="d-flex align-center flex-wrap mb-3" style="gap: 0.5rem">
                <v-btn
                  variant="tonal"
                  color="primary"
                  size="small"
                  prepend-icon="mdi-creation"
                  :loading="suggesting"
                  :disabled="suggesting || loading"
                  data-test="suggest-answer"
                  @click="suggestWithAi"
                >
                  {{
                    currentAnswer.trim() ? 'Sugerir outra resposta com IA' : 'Sugerir resposta com IA'
                  }}
                </v-btn>
                <v-chip
                  v-if="aiFilled && !answerEdited"
                  size="small"
                  color="info"
                  variant="tonal"
                  prepend-icon="mdi-lightbulb-on"
                  data-test="ai-filled-hint"
                >
                  Sugerido pela IA — edite à vontade
                </v-chip>
              </div>

              <!-- Já existe texto na resposta: a sugestão não sobrescreve, o usuário escolhe -->
              <v-alert
                v-if="pendingSuggestion"
                type="info"
                variant="tonal"
                density="comfortable"
                class="mb-3"
                data-test="pending-suggestion"
              >
                <strong>Sugestão da IA:</strong>
                <p class="mb-2 mt-1">{{ pendingSuggestion }}</p>
                <div class="d-flex" style="gap: 0.5rem">
                  <v-btn size="small" color="primary" @click="usePendingSuggestion">
                    Substituir minha resposta
                  </v-btn>
                  <v-btn size="small" variant="text" @click="pendingSuggestion = ''">Descartar</v-btn>
                </div>
              </v-alert>

              <v-alert
                v-if="suggestionError"
                type="warning"
                variant="tonal"
                density="comfortable"
                closable
                class="mb-3"
                data-test="suggestion-error"
                @click:close="clearSuggestionError"
              >
                {{ suggestionError }}
              </v-alert>
            </div>

            <!-- Botões de navegação -->
            <div class="d-flex justify-space-between">
              <v-btn v-if="currentQuestionIndex > 0" @click="previousQuestion" variant="text">
                <v-icon start>mdi-arrow-left</v-icon>
                Anterior
              </v-btn>
              <v-spacer />
              <v-btn
                v-if="currentQuestionIndex < questions.length - 1"
                @click="nextQuestion"
                color="primary"
                :disabled="!currentAnswer.trim()"
              >
                Próxima
                <v-icon end>mdi-arrow-right</v-icon>
              </v-btn>
              <v-btn v-else @click="finishQuestions" color="primary" :disabled="!currentAnswer.trim()">
                Gerar Objetivo SMART
                <v-icon end>mdi-check</v-icon>
              </v-btn>
            </div>
          </div>
        </div>

        <!-- Fase 2: Objetivo SMART -->
        <div v-if="phase === 2">
          <v-alert type="success" variant="tonal" class="mb-4">
            ✅ Objetivo SMART gerado com sucesso!
          </v-alert>

          <div v-if="smartObjective">
            <div class="smart-card mb-3">
              <div class="smart-label">📌 Resumo Executivo</div>
              <p class="smart-content">{{ smartObjective.summary }}</p>
            </div>

            <v-alert
              v-if="smartReality"
              :type="smartReality.adjusted ? 'warning' : 'info'"
              variant="tonal"
              class="mb-3 smart-reality"
            >
              <div class="smart-label">📐 Esforço real × prazo</div>
              <div>
                <strong>Esforço estimado:</strong> {{ smartReality.effortText }}
                <span v-if="smartReality.paceText"> · {{ smartReality.paceText }}</span>
              </div>
              <div v-if="smartReality.deadlineText">
                <strong>Prazo {{ smartReality.adjusted ? 'ajustado' : 'final' }}:</strong>
                {{ smartReality.deadlineText }}
              </div>
              <div v-if="smartReality.adjustmentText" class="mt-1">
                {{ smartReality.adjustmentText }}
              </div>
              <div v-if="smartReality.basis" class="text-caption mt-1">
                Base da estimativa: {{ smartReality.basis }}
              </div>
            </v-alert>

            <div class="smart-card mb-3">
              <div class="smart-label">🎯 Específico (Specific)</div>
              <p class="smart-content">{{ smartObjective.specific }}</p>
            </div>

            <div class="smart-card mb-3">
              <div class="smart-label">📊 Mensurável (Measurable)</div>
              <p class="smart-content">{{ smartObjective.measurable }}</p>
            </div>

            <div class="smart-card mb-3">
              <div class="smart-label">✅ Atingível (Achievable)</div>
              <p class="smart-content">{{ smartObjective.achievable }}</p>
            </div>

            <div class="smart-card mb-3">
              <div class="smart-label">💡 Relevante (Relevant)</div>
              <p class="smart-content">{{ smartObjective.relevant }}</p>
            </div>

            <div class="smart-card mb-3">
              <div class="smart-label">⏰ Temporal (Time-bound)</div>
              <p class="smart-content">{{ smartObjective.temporal }}</p>
            </div>

            <div class="smart-card mb-3">
              <div class="smart-label">🕒 Capacidade Semanal</div>
              <p class="smart-content">
                <span v-if="smartObjective.weeklyHours && smartObjective.weeklyHours > 0">
                  {{ smartObjective.weeklyHours }}h por semana
                </span>
                <span v-else>
                  Não informada. Gere/replaneje o SMART para incluir horas por semana antes da WBS.
                </span>
              </p>
            </div>

            <div v-if="smartObjective.risks && smartObjective.risks.length > 0" class="smart-card">
              <div class="smart-label">⚠️ Riscos Identificados</div>
              <ul class="risks-list">
                <li v-for="(risk, index) in smartObjective.risks" :key="index">
                  {{ risk }}
                </li>
              </ul>
            </div>
          </div>
        </div>

        <!-- Fase 3: WBS (Work Breakdown Structure) -->
        <div v-if="phase === 3">
          <v-alert type="info" variant="tonal" class="mb-4">
            📊 WBS gerada a partir do objetivo SMART.
            <span class="text-caption d-block mt-1"
              >Regra 8/80: cada pacote de trabalho deve ter entre 8h e 80h estimadas. Depois, os pacotes
              são distribuídos em ondas e cada onda é detalhada em micro-tarefas.</span
            >
          </v-alert>

          <v-alert
            v-if="budgetValidation"
            :type="budgetValidation.overBudget || budgetValidation.underBudget ? 'warning' : 'success'"
            variant="tonal"
            class="mb-4"
          >
            <div>
              <strong>{{ smartReality ? 'Cobertura do esforço da meta:' : 'Budget global:' }}</strong>
              {{ budgetValidation.totalLeafHours.toFixed(1) }}h /
              {{ budgetValidation.budgetHours.toFixed(1) }}h ({{
                budgetValidation.utilizationPct.toFixed(1)
              }}%).
            </div>
            <div v-if="budgetValidation.underBudget" class="text-caption mt-1">
              Os pacotes cobrem menos de 90% do esforço necessário: faltam etapas da meta. Gere a WBS
              novamente ou acrescente pacotes antes de planejar as ondas.
            </div>
            <div v-if="budgetValidation.overBudget" class="text-caption mt-1">
              Excesso de {{ budgetValidation.deltaHours.toFixed(1) }}h. Escolha como deseja resolver
              antes de salvar/planejar.
            </div>
            <div v-if="budgetValidation.overBudget" class="d-flex flex-wrap gap-2 mt-3">
              <v-btn
                color="warning"
                variant="flat"
                size="small"
                :loading="resolvingBudget"
                @click="resolveBudget('normalize')"
              >
                Normalizar para o budget
              </v-btn>
              <v-btn
                color="error"
                variant="outlined"
                size="small"
                :disabled="resolvingBudget"
                @click="resolveBudget('reject')"
              >
                Rejeitar e voltar ao SMART
              </v-btn>
            </div>
          </v-alert>

          <div v-if="wbsNodes.length > 0">
            <!-- Validation summary -->
            <v-alert
              v-if="wbsValidation"
              :type="wbsValidation.valid ? 'success' : 'warning'"
              variant="tonal"
              class="mb-4"
            >
              <span v-if="wbsValidation.valid"
                >✅ Todos os pacotes de trabalho respeitam a regra 8/80!</span
              >
              <span v-else>⚠️ {{ wbsValidation.violations.length }} pacote(s) fora da regra 8/80.</span>
            </v-alert>

            <!-- WBS Tree -->
            <div class="wbs-tree-container" style="max-height: 400px; overflow-y: auto">
              <div v-for="node in wbsNodes" :key="node.name" class="wbs-node mb-2">
                <div class="d-flex align-center">
                  <v-icon size="18" class="mr-2" color="primary">mdi-folder-outline</v-icon>
                  <strong>{{ node.name }}</strong>
                  <v-chip
                    v-if="node.estimatedHours"
                    size="x-small"
                    class="ml-2"
                    :color="isValidHours(node.estimatedHours) ? 'success' : 'warning'"
                  >
                    {{ node.estimatedHours }}h
                  </v-chip>
                </div>
                <p v-if="node.description" class="text-caption text-medium-emphasis ml-7 mb-1">
                  {{ node.description }}
                </p>

                <!-- Children -->
                <div v-if="node.children && node.children.length > 0" class="ml-6">
                  <div v-for="child in node.children" :key="child.name" class="wbs-child mb-1">
                    <div class="d-flex align-center">
                      <v-icon size="16" class="mr-2" color="secondary">mdi-file-document-outline</v-icon>
                      <span>{{ child.name }}</span>
                      <v-chip
                        v-if="child.estimatedHours"
                        size="x-small"
                        class="ml-2"
                        :color="isValidHours(child.estimatedHours) ? 'success' : 'warning'"
                      >
                        {{ child.estimatedHours }}h
                      </v-chip>
                    </div>
                    <p v-if="child.description" class="text-caption text-medium-emphasis ml-7 mb-0">
                      {{ child.description }}
                    </p>

                    <!-- Level 3 children -->
                    <div v-if="child.children && child.children.length > 0" class="ml-6">
                      <div v-for="leaf in child.children" :key="leaf.name" class="wbs-leaf mb-1">
                        <div class="d-flex align-center">
                          <v-icon size="14" class="mr-2" color="grey">mdi-circle-small</v-icon>
                          <span class="text-body-2">{{ leaf.name }}</span>
                          <v-chip
                            v-if="leaf.estimatedHours"
                            size="x-small"
                            class="ml-2"
                            :color="isValidHours(leaf.estimatedHours) ? 'success' : 'warning'"
                          >
                            {{ leaf.estimatedHours }}h
                          </v-chip>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Stats -->
            <v-divider class="my-3" />
            <div class="d-flex justify-space-between text-caption text-medium-emphasis">
              <span>Total de pacotes folha: {{ totalLeafCount }}</span>
              <span>Horas estimadas: {{ totalEstimatedHours }}h</span>
            </div>
          </div>
        </div>

        <!-- Loading -->
        <div v-if="loading" class="text-center py-8">
          <v-progress-circular indeterminate color="primary" size="64" />
          <p class="mt-4 text-body-1">{{ loadingMessage }}</p>
        </div>
      </v-card-text>

      <v-card-actions class="pa-4">
        <v-btn v-if="phase === 3" @click="phase = 2" variant="text">
          <v-icon start>mdi-arrow-left</v-icon>
          Voltar ao SMART
        </v-btn>
        <v-spacer />
        <v-btn @click="handleClose" variant="text"> Cancelar </v-btn>
        <v-btn
          v-if="phase === 2"
          @click="generateWBS"
          color="primary"
          :disabled="loading || !smartObjective?.weeklyHours || smartObjective.weeklyHours <= 0"
        >
          <v-icon start>mdi-file-tree</v-icon>
          Gerar WBS
        </v-btn>
        <v-btn v-if="phase === 2" @click="saveAndClose" color="success" :disabled="loading">
          Salvar SMART
        </v-btn>
        <v-btn
          v-if="phase === 3"
          @click="convertAndClose"
          color="primary"
          :disabled="loading || wbsNodes.length === 0 || !!budgetValidation?.overBudget"
        >
          <v-icon start>mdi-check-all</v-icon>
          Planejar Ondas e Concluir
        </v-btn>
        <v-btn
          v-if="phase === 3"
          @click="saveWBSAndClose"
          color="success"
          :disabled="loading || wbsNodes.length === 0 || !!budgetValidation?.overBudget"
        >
          Salvar WBS
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useNuxtApp } from '#app';
import { notify } from '~/composables/ui/useNotice';
import { useAnswerSuggestion } from '~/features/projects/composables/useAnswerSuggestion';
import {
  summarizeSmartReality,
  type SmartRealityFields,
} from '~/features/projects/composables/useSmartReality';

interface SmartObjective extends SmartRealityFields {
  specific: string;
  measurable: string;
  achievable: string;
  relevant: string;
  temporal: string;
  weeklyHours?: number;
  summary: string;
  risks: string[];
}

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
  (e: 'wbs-generated'): void;
}

const props = defineProps<Props>();
const emit = defineEmits<Emits>();

const phase = ref(1);
const loading = ref(false);
const loadingMessage = ref('');

// Fase 1: Perguntas
const questions = ref<string[]>([]);
const answers = ref<string[]>([]);
const conversationId = ref('');
const currentQuestionIndex = ref(0);
const currentAnswer = ref('');
const answerEdited = ref(false);
// Sugestão da IA: só quando o usuário pede (não há chamada automática)
const aiFilled = ref(false);
const pendingSuggestion = ref('');
const nuxtApp = useNuxtApp() as any;
const {
  suggesting,
  errorMessage: suggestionError,
  requestSuggestion,
  clearError: clearSuggestionError,
} = useAnswerSuggestion((url, body) => nuxtApp.$api.post(url, body));

// Fase 2: Objetivo SMART (antes era Fase 3)
const smartObjective = ref<SmartObjective | null>(null);
// Esforço que a meta exige × prazo (calculado no backend ao gerar o SMART)
const smartReality = computed(() => summarizeSmartReality(smartObjective.value));

// Fase 3: WBS
interface WBSNodeUI {
  name: string;
  description?: string;
  level: number;
  estimatedHours: number;
  children?: WBSNodeUI[];
}
interface WBSValidation {
  valid: boolean;
  violations: { nodeName?: string; hours?: number; reason?: string }[];
}
interface WBSBudgetValidation {
  budgetHours: number;
  totalLeafHours: number;
  overBudget: boolean;
  underBudget?: boolean;
  deltaHours: number;
  utilizationPct: number;
  weeklyHours?: number;
  weeksAvailable?: number;
}
const wbsNodes = ref<WBSNodeUI[]>([]);
const wbsValidation = ref<WBSValidation | null>(null);
const budgetValidation = ref<WBSBudgetValidation | null>(null);
const resolvingBudget = ref(false);
const showError = ref(false);
const errorMessage = ref('');

function setError(message: string) {
  errorMessage.value = message;
  showError.value = true;
}

function clearError() {
  errorMessage.value = '';
  showError.value = false;
}

// Carrega perguntas automaticamente quando o dialog abre
watch(
  () => props.modelValue,
  (newValue) => {
    if (newValue && phase.value === 1 && questions.value.length === 0) {
      generateQuestions();
    }
  },
);

// Ao mudar de pergunta, restaura a resposta salva e limpa o estado da sugestão
watch(currentQuestionIndex, (newIndex) => {
  if (newIndex >= 0 && newIndex < questions.value.length) {
    currentAnswer.value = answers.value[newIndex] || '';
    answerEdited.value = !!answers.value[newIndex];
    aiFilled.value = false;
    pendingSuggestion.value = '';
    clearSuggestionError();
  }
});

const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
});

const phaseTitle = computed(() => {
  switch (phase.value) {
    case 1:
      return 'Refinamento (Catchball)';
    case 2:
      return 'Objetivo SMART';
    case 3:
      return 'WBS (Work Breakdown Structure)';
    default:
      return '';
  }
});

const canProceed = computed(() => {
  if (phase.value === 1) return currentAnswer.value.trim().length > 0;
  return false;
});

async function nextQuestion() {
  // Salva resposta atual
  answers.value[currentQuestionIndex.value] = currentAnswer.value;

  // Avança para próxima pergunta
  if (currentQuestionIndex.value < questions.value.length - 1) {
    currentQuestionIndex.value++;
  }
}

async function previousQuestion() {
  // Salva resposta atual
  answers.value[currentQuestionIndex.value] = currentAnswer.value;

  // Volta para pergunta anterior
  if (currentQuestionIndex.value > 0) {
    currentQuestionIndex.value--;
  }
}

async function finishQuestions() {
  // Salva última resposta
  answers.value[currentQuestionIndex.value] = currentAnswer.value;

  // Gera objetivo SMART
  await generateSmartObjective();
}

function onAnswerInput() {
  answerEdited.value = true;
}

// Nome, descrição e objetivos: a IA usa isso mesmo se o servidor perdeu a conversa
function projectContextText(): string {
  const lines = [`Nome: ${props.projectName}`, `Descrição: ${props.projectDescription}`];
  if (props.shortTermGoal) lines.push(`Curto prazo: ${props.shortTermGoal}`);
  if (props.midTermGoal) lines.push(`Médio prazo: ${props.midTermGoal}`);
  if (props.longTermGoal) lines.push(`Longo prazo: ${props.longTermGoal}`);
  return lines.join('\n');
}

/**
 * Pede uma sugestão de resposta à IA para a pergunta atual.
 * Resposta vazia: a sugestão entra direto no campo (editável).
 * Já há texto: a sugestão aparece à parte e o usuário escolhe se substitui.
 */
async function suggestWithAi() {
  const index = currentQuestionIndex.value;
  pendingSuggestion.value = '';

  const text = await requestSuggestion({
    projectId: props.projectId,
    conversationId: conversationId.value,
    questionIndex: index,
    question: questions.value[index],
    previousAnswers: answers.value.filter((_, i) => i < index),
    projectContext: projectContextText(),
  });

  // O usuário pode ter trocado de pergunta enquanto a IA respondia
  if (!text || index !== currentQuestionIndex.value) return;

  if (!currentAnswer.value.trim()) {
    currentAnswer.value = text;
    aiFilled.value = true;
    answerEdited.value = false;
  } else {
    pendingSuggestion.value = text;
  }
}

function usePendingSuggestion() {
  currentAnswer.value = pendingSuggestion.value;
  pendingSuggestion.value = '';
  aiFilled.value = true;
  answerEdited.value = false;
}

async function nextPhase() {
  if (phase.value === 1) {
    await generateSmartObjective();
  }
}

function previousPhase() {
  if (phase.value > 1) {
    phase.value--;
  }
}

async function generateQuestions() {
  // Validate projectId before making any API calls
  if (
    !props.projectId ||
    String(props.projectId).trim() === 'undefined' ||
    String(props.projectId).trim() === ''
  ) {
    setError('❌ Erro: Project ID não definido. Salve o projeto antes de usar o planejador com IA.');
    return;
  }

  clearError();

  loading.value = true;
  loadingMessage.value = 'Gerando perguntas estratégicas...';

  try {
    const { $api } = useNuxtApp() as any;
    const response = await $api.post(`/projects/${props.projectId}/plan-with-ai`, {
      projectName: props.projectName,
      projectDescription: props.projectDescription,
      shortTermGoal: props.shortTermGoal,
      midTermGoal: props.midTermGoal,
      longTermGoal: props.longTermGoal,
    });

    questions.value = response.data.questions;
    conversationId.value = response.data.conversationId;
    answers.value = new Array(questions.value.length).fill('');
    currentQuestionIndex.value = 0;
  } catch (error) {
    console.error('Erro ao gerar perguntas:', error);
    notify('Erro ao gerar perguntas. Tente novamente.', 'error');
  } finally {
    loading.value = false;
  }
}

async function generateSmartObjective() {
  // Validate projectId before making any API calls
  if (
    !props.projectId ||
    String(props.projectId).trim() === 'undefined' ||
    String(props.projectId).trim() === ''
  ) {
    setError('❌ Erro: Project ID não definido. Salve o projeto antes de continuar.');
    return;
  }

  clearError();

  loading.value = true;
  loadingMessage.value = 'Estimando o esforço real da meta e gerando o objetivo SMART...';

  try {
    const { $api } = useNuxtApp() as any;
    const response = await $api.post(`/projects/${props.projectId}/refine-objective`, {
      conversationId: conversationId.value,
      answers: answers.value,
    });

    smartObjective.value = response.data.smart;
    if (!smartObjective.value?.weeklyHours || smartObjective.value.weeklyHours <= 0) {
      setError('Informe horas semanais no SMART antes de gerar WBS. Replaneje se necessário.');
    }
    phase.value = 2;
  } catch (error) {
    console.error('Erro ao gerar objetivo SMART:', error);
    notify('Erro ao gerar objetivo SMART. Tente novamente.', 'error');
  } finally {
    loading.value = false;
  }
}

function isValidHours(hours: number): boolean {
  return hours >= 8 && hours <= 80;
}

function countLeaves(nodes: WBSNodeUI[]): number {
  let count = 0;
  for (const node of nodes) {
    if (!node.children || node.children.length === 0) {
      count++;
    } else {
      count += countLeaves(node.children);
    }
  }
  return count;
}

function sumHours(nodes: WBSNodeUI[]): number {
  let total = 0;
  for (const node of nodes) {
    if (!node.children || node.children.length === 0) {
      total += node.estimatedHours || 0;
    } else {
      total += sumHours(node.children);
    }
  }
  return total;
}

const totalLeafCount = computed(() => countLeaves(wbsNodes.value));
const totalEstimatedHours = computed(() => sumHours(wbsNodes.value));

async function generateWBS() {
  if (!smartObjective.value) return;

  if (!props.projectId || String(props.projectId).trim() === 'undefined') {
    setError('❌ Erro: Project ID não definido. Salve o projeto antes de gerar WBS.');
    return;
  }

  const weeklyHours = Number(smartObjective.value.weeklyHours);
  if (!Number.isFinite(weeklyHours) || weeklyHours <= 0) {
    setError('Defina horas semanais no SMART antes de gerar WBS.');
    return;
  }

  clearError();

  loading.value = true;
  loadingMessage.value = 'Gerando WBS a partir do objetivo SMART...';

  try {
    const { $api } = useNuxtApp() as any;
    const response = await $api.post(`/projects/${props.projectId}/generate-wbs`, {
      specific: smartObjective.value.specific,
      measurable: smartObjective.value.measurable,
      achievable: smartObjective.value.achievable,
      relevant: smartObjective.value.relevant,
      temporal: smartObjective.value.temporal,
      weeklyHours,
    });

    const responseData = response.data || {};
    const nodes =
      responseData.nodes || responseData.wbs || (Array.isArray(responseData) ? responseData : []);

    if (!Array.isArray(nodes)) {
      throw new Error('Resposta inválida da geração WBS');
    }

    wbsNodes.value = nodes;
    wbsValidation.value = responseData.validation || null;
    budgetValidation.value = responseData.budgetValidation || null;
    phase.value = 3;

    // Validate
    if (!wbsValidation.value) {
      try {
        const valResponse = await $api.post(`/projects/${props.projectId}/wbs/validate`, {
          nodes: wbsNodes.value,
        });
        wbsValidation.value = valResponse.data;
      } catch {
        wbsValidation.value = null;
      }
    }
  } catch (error) {
    console.error('Erro ao gerar WBS:', error);
    notify('Erro ao gerar WBS. Tente novamente.', 'error');
  } finally {
    loading.value = false;
  }
}

async function convertAndClose() {
  if (!props.projectId || String(props.projectId).trim() === 'undefined') {
    setError('❌ Erro: Project ID não definido. Salve o projeto antes de planejar as ondas.');
    return;
  }

  if (budgetValidation.value?.overBudget) {
    setError('Resolva o estouro de budget da WBS antes de planejar as ondas.');
    return;
  }

  clearError();

  loading.value = true;
  loadingMessage.value = 'Planejando ondas a partir da WBS...';

  try {
    const { $api } = useNuxtApp() as any;
    // Save WBS first
    await $api.post(`/projects/${props.projectId}/save-wbs`, {
      nodes: wbsNodes.value,
    });
    // Rolling Wave: distribui os pacotes em ondas; as micro-tarefas são detalhadas onda a onda.
    await $api.post(`/projects/${props.projectId}/generate-waves`, { waveLengthDays: 28 });

    // Emit SMART objective if generated
    if (smartObjective.value) {
      emit('objective-generated', smartObjective.value);
    }
    emit('wbs-generated');
    handleClose();
  } catch (error) {
    console.error('Erro ao planejar ondas:', error);
    notify('Erro ao planejar as ondas. Tente novamente.', 'error');
  } finally {
    loading.value = false;
  }
}

async function saveWBSAndClose() {
  if (!props.projectId || String(props.projectId).trim() === 'undefined') {
    setError('❌ Erro: Project ID não definido. Salve o projeto antes de salvar WBS.');
    return;
  }

  if (budgetValidation.value?.overBudget) {
    setError('Resolva o estouro de budget da WBS antes de salvar.');
    return;
  }

  clearError();

  loading.value = true;
  loadingMessage.value = 'Salvando WBS...';

  try {
    const { $api } = useNuxtApp() as any;
    await $api.post(`/projects/${props.projectId}/save-wbs`, {
      nodes: wbsNodes.value,
    });

    if (smartObjective.value) {
      emit('objective-generated', smartObjective.value);
    }
    emit('wbs-generated');
    handleClose();
  } catch (error) {
    console.error('Erro ao salvar WBS:', error);
    notify('Erro ao salvar WBS. Tente novamente.', 'error');
  } finally {
    loading.value = false;
  }
}

function saveAndClose() {
  if (smartObjective.value) {
    emit('objective-generated', smartObjective.value);
  }
  handleClose();
}

async function resolveBudget(strategy: 'normalize' | 'reject') {
  if (!props.projectId || !budgetValidation.value) return;

  resolvingBudget.value = true;
  try {
    const { $api } = useNuxtApp() as any;
    const response = await $api.post(`/projects/${props.projectId}/wbs/resolve-budget`, {
      nodes: wbsNodes.value,
      budgetHours: budgetValidation.value.budgetHours,
      strategy,
    });

    const data = response.data || {};
    if (strategy === 'reject') {
      wbsNodes.value = [];
      wbsValidation.value = null;
      budgetValidation.value = null;
      phase.value = 2;
      setError('WBS rejeitada por excesso de budget. Ajuste/replaneje o SMART e gere novamente.');
      return;
    }

    if (Array.isArray(data.nodes)) {
      wbsNodes.value = data.nodes;
    }
    wbsValidation.value = data.validation || wbsValidation.value;
    budgetValidation.value = data.budgetValidation || budgetValidation.value;

    if (!budgetValidation.value?.overBudget) {
      clearError();
    }
  } catch (error) {
    console.error('Erro ao resolver budget da WBS:', error);
    setError('Não foi possível resolver o budget da WBS. Tente novamente.');
  } finally {
    resolvingBudget.value = false;
  }
}

function handleClose() {
  // Reset
  phase.value = 1;
  questions.value = [];
  answers.value = [];
  conversationId.value = '';
  smartObjective.value = null;
  wbsNodes.value = [];
  wbsValidation.value = null;
  currentQuestionIndex.value = 0;
  currentAnswer.value = '';
  answerEdited.value = false;
  aiFilled.value = false;
  pendingSuggestion.value = '';
  clearSuggestionError();
  budgetValidation.value = null;
  resolvingBudget.value = false;
  clearError();
  isOpen.value = false;
}
</script>

<style scoped>
.smart-card {
  background: #f8fafc;
  border-left: 4px solid #3b82f6;
  padding: 1rem;
  border-radius: 6px;
}

.smart-label {
  font-weight: 600;
  font-size: 0.95rem;
  color: #1e293b;
  margin-bottom: 0.5rem;
}

.smart-content {
  margin: 0;
  color: #475569;
  font-size: 0.9rem;
  line-height: 1.6;
}

.risks-list {
  margin: 0;
  padding-left: 1.5rem;
  color: #475569;
  font-size: 0.9rem;
}

.risks-list li {
  margin-bottom: 0.5rem;
}
</style>
