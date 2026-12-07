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

            <ProjectMaterialsPanel :project-id="projectId" />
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
  (e: 'wbs-generated'): void;
}

const props = defineProps<Props>();
const emit = defineEmits<Emits>();

// O planejamento (fases, chamadas ao servidor, avisos e fechamento) fica em useProjectPlanner; aqui só se desenha.
const {
  phase,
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
  wbsNodes,
  wbsValidation,
  budgetValidation,
  resolvingBudget,
  showError,
  errorMessage,
  isOpen,
  phaseTitle,
  totalLeafCount,
  totalEstimatedHours,
  isValidHours,
  generateWBS,
  convertAndClose,
  saveWBSAndClose,
  saveAndClose,
  resolveBudget,
  handleClose,
} = useProjectPlanner(props, emit);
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
