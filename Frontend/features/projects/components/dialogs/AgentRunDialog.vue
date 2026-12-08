<template>
  <v-dialog v-model="isOpen" width="880" max-height="92vh" persistent>
    <v-card data-testid="agent-dialog">
      <v-card-title class="d-flex align-center justify-space-between">
        <span>🤖 Montar o plano com o agente</span>
        <v-btn icon="mdi-close" variant="text" data-testid="agent-close" @click="close" />
      </v-card-title>

      <v-card-text class="agent-body">
        <v-alert
          v-if="agent.error.value"
          type="error"
          variant="tonal"
          density="compact"
          class="mb-3"
          data-testid="agent-error"
        >
          {{ agent.error.value }}
        </v-alert>

        <!-- Antes de começar -->
        <div v-if="!agent.run.value" data-testid="agent-intro">
          <p class="text-body-2 mb-3">
            O agente parte do objetivo SMART do projeto e monta o plano inteiro: WBS, ondas, ritmo e
            prazo e riscos. Ele confere cada etapa e corrige o que reprovar.
            <strong>Nada entra no projeto antes de você aprovar.</strong>
          </p>
          <v-checkbox
            v-model="agent.options.value.useResearch"
            density="compact"
            hide-details
            label="Usar a pesquisa já guardada (melhor método e causas reais de falha)"
            data-testid="agent-opt-research"
          />
          <v-checkbox
            v-model="agent.options.value.calibrate"
            density="compact"
            hide-details
            label="Calibrar as horas com quanto tempo executores reais levam (pesquisa na web, usa o modelo forte)"
            data-testid="agent-opt-calibrate"
          />
        </div>

        <!-- Progresso por etapa -->
        <div v-else>
          <div class="agent-progress">
            <v-progress-linear :model-value="agent.progress.value" color="primary" height="6" rounded />
            <span class="agent-budget" data-testid="agent-budget">{{ agent.budgetText.value }}</span>
          </div>

          <ul class="agent-steps" data-testid="agent-steps">
            <li
              v-for="step in agent.run.value.steps"
              :key="step.id"
              :class="['agent-step', `is-${step.status}`]"
              :data-testid="`agent-step-${step.id}`"
            >
              <span class="agent-step-icon" aria-hidden="true">{{ STATUS_ICON[step.status] }}</span>
              <span class="agent-step-name">{{ AGENT_STEP_LABELS[step.id] ?? step.id }}</span>
              <span class="agent-step-state">{{ stepStateText(step) }}</span>
              <ul
                v-if="step.violations.length || step.notes.length || step.error"
                class="agent-step-notes"
              >
                <li v-for="(v, i) in step.violations" :key="`v${i}`" class="is-warn">{{ v }}</li>
                <li v-if="step.error" class="is-warn">{{ step.error }}</li>
                <li v-for="(n, i) in step.notes" :key="`n${i}`">{{ n }}</li>
              </ul>
            </li>
          </ul>

          <!-- Parou: o usuário decide -->
          <div v-if="agent.isStopped.value" class="agent-stop" data-testid="agent-stop">
            <p v-if="agent.status.value === 'budget_exhausted'">
              O limite de {{ agent.run.value.limits.maxCalls }} chamadas de IA desta execução acabou. O
              que já foi feito está guardado; continuar usa um limite novo.
            </p>
            <p v-else-if="agent.status.value === 'interrupted'">
              O servidor reiniciou no meio da execução. O que já foi feito está guardado.
            </p>
            <p v-else-if="agent.status.value === 'needs_attention'">
              Uma etapa não passou na conferência. Tente de novo, ou siga assim mesmo se a decisão for
              sua (por exemplo, aceitar um prazo apertado).
            </p>
            <p v-else>A execução falhou. Descarte e comece de novo.</p>
          </div>

          <!-- Rascunho pronto: revisão por seção -->
          <div v-if="agent.isReady.value" class="agent-review" data-testid="agent-review">
            <section v-if="agent.run.value.draft.smart" class="agent-section">
              <v-checkbox
                v-model="agent.approveSmart.value"
                density="compact"
                hide-details
                data-testid="agent-approve-smart"
              >
                <template #label><strong>🎯 Objetivo SMART</strong></template>
              </v-checkbox>
              <p class="agent-text">{{ agent.run.value.draft.smart.summary }}</p>
              <p class="agent-meta">
                <span v-if="agent.run.value.draft.smart.weeklyHours"
                  >{{ agent.run.value.draft.smart.weeklyHours }}h por semana</span
                >
                <span v-if="agent.run.value.draft.smart.deadline">
                  · prazo {{ dateText(agent.run.value.draft.smart.deadline) }}</span
                >
              </p>
            </section>

            <section v-if="agent.run.value.draft.wbs" class="agent-section">
              <v-checkbox
                v-model="agent.approveWbs.value"
                density="compact"
                hide-details
                data-testid="agent-approve-wbs"
              >
                <template #label><strong>🌳 WBS</strong></template>
              </v-checkbox>
              <p class="agent-meta" data-testid="agent-wbs-validation">
                <template v-if="agent.wbsValidation.value.valid"
                  >✅ Todos os pacotes respeitam a regra 8/80</template
                >
                <template v-else
                  >⚠️ {{ agent.wbsValidation.value.violations.length }} pacote(s) fora da regra
                  8/80</template
                >
                <template v-if="agent.wbsBudget.value">
                  · {{ agent.wbsBudget.value.totalLeafHours.toFixed(1) }}h de
                  {{ agent.wbsBudget.value.budgetHours.toFixed(1) }}h do esforço da meta
                </template>
              </p>
              <p
                v-if="agent.wbsBudget.value?.overBudget"
                class="agent-warn"
                data-testid="agent-over-budget"
              >
                A soma passa do orçamento em {{ agent.wbsBudget.value.deltaHours.toFixed(1) }}h: reduza
                os pacotes para aprovar.
              </p>
              <div class="agent-wbs">
                <WbsReviewPanel :nodes="agent.wbsNodes.value" @update:nodes="agent.editWbs" />
              </div>
            </section>

            <section v-if="agent.waves.value.length" class="agent-section">
              <v-checkbox
                v-model="agent.approveWaves.value"
                density="compact"
                hide-details
                :disabled="!agent.approveWbs.value"
                data-testid="agent-approve-waves"
              >
                <template #label
                  ><strong>🌊 Ondas ({{ agent.waves.value.length }})</strong></template
                >
              </v-checkbox>
              <ul class="agent-waves">
                <li v-for="wave in agent.waves.value" :key="wave.waveNumber">
                  <strong>Onda {{ wave.waveNumber }}</strong> · {{ dateText(wave.startDate) }} a
                  {{ dateText(wave.endDate) }} · {{ wave.hours }}h
                  <span class="agent-meta"> {{ wave.packages.join(', ') }}</span>
                </li>
              </ul>
            </section>

            <section v-if="agent.pace.value" class="agent-section" data-testid="agent-pace">
              <strong>⏱️ Ritmo e prazo</strong>
              <p class="agent-meta">
                {{ agent.pace.value.totalHours }}h no ritmo de {{ agent.pace.value.weeklyHours }}h por
                semana levam {{ agent.pace.value.requiredWeeks }} semanas<template
                  v-if="agent.pace.value.weeksAvailable"
                >
                  (até o prazo são {{ agent.pace.value.weeksAvailable }})</template
                >.
              </p>
            </section>

            <section v-if="agent.risks.value.length" class="agent-section">
              <strong>⚠️ Riscos (escolha os que entram no projeto)</strong>
              <label
                v-for="(risk, i) in agent.risks.value"
                :key="i"
                class="agent-risk"
                :data-testid="`agent-risk-${i}`"
              >
                <input
                  type="checkbox"
                  :checked="agent.chosenRisks.value.includes(i)"
                  @change="agent.toggleRisk(i)"
                />
                <span :class="['agent-sev', `sev-${risk.severity}`]">{{ risk.severity }}</span>
                <span>{{ risk.description }}</span>
              </label>
            </section>

            <section
              v-if="agent.calibration.value"
              class="agent-section"
              data-testid="agent-calibration"
            >
              <strong>📏 Calibração</strong>
              <p class="agent-meta">
                Executores reais levam de {{ agent.calibration.value.estimate.optimisticHours }}h a
                {{ agent.calibration.value.estimate.pessimisticHours }}h; o plano soma
                {{ agent.calibration.value.plannedHours }}h.
              </p>
            </section>
          </div>

          <v-alert
            v-if="agent.status.value === 'approved'"
            type="success"
            variant="tonal"
            density="compact"
            data-testid="agent-approved"
          >
            Plano aprovado: {{ appliedText }}.
          </v-alert>
        </div>
      </v-card-text>

      <v-card-actions class="pa-4">
        <v-btn
          v-if="agent.run.value && agent.status.value !== 'approved'"
          variant="text"
          :disabled="agent.busy.value"
          data-testid="agent-discard"
          @click="discard"
        >
          Descartar
        </v-btn>
        <v-spacer />
        <template v-if="!agent.run.value">
          <v-btn
            color="primary"
            prepend-icon="mdi-robot"
            :loading="agent.busy.value"
            data-testid="agent-start"
            @click="agent.start()"
          >
            Montar o plano
          </v-btn>
        </template>
        <template v-else-if="agent.isStopped.value && agent.status.value !== 'failed'">
          <v-btn
            v-if="agent.status.value === 'needs_attention'"
            variant="outlined"
            :disabled="agent.busy.value"
            data-testid="agent-accept"
            @click="agent.resume(true)"
          >
            Seguir assim mesmo
          </v-btn>
          <v-btn
            color="primary"
            :loading="agent.busy.value"
            data-testid="agent-resume"
            @click="agent.resume(false)"
          >
            {{ agent.status.value === 'needs_attention' ? 'Tentar de novo' : 'Continuar' }}
          </v-btn>
        </template>
        <v-btn
          v-else-if="agent.isReady.value"
          color="success"
          :disabled="!agent.canApprove.value"
          :loading="agent.busy.value"
          data-testid="agent-approve"
          @click="approve"
        >
          Aprovar plano
        </v-btn>
        <v-btn
          v-else-if="agent.status.value === 'approved'"
          color="primary"
          data-testid="agent-done"
          @click="close"
          >Fechar</v-btn
        >
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue';
import WbsReviewPanel from '~/features/projects/components/WbsReviewPanel.vue';
import {
  AGENT_STEP_LABELS,
  useAgentRun,
  type AgentStepState,
} from '~/features/projects/composables/useAgentRun';

const props = defineProps<{ modelValue: boolean; projectId: string }>();
const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
  (e: 'approved'): void;
}>();

const agent = useAgentRun(() => props.projectId);

const isOpen = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
});

const STATUS_ICON: Record<AgentStepState['status'], string> = {
  pending: '⏳',
  running: '🔄',
  done: '✅',
  skipped: '➖',
  needs_attention: '⚠️',
  failed: '❌',
};

function stepStateText(step: AgentStepState): string {
  if (step.status === 'running')
    return step.attempts > 1 ? `tentativa ${step.attempts}` : 'em andamento';
  if (step.status === 'skipped') return 'não pedida';
  if (step.status === 'done' && step.attempts > 1) return `ok na tentativa ${step.attempts}`;
  if (step.status === 'needs_attention') return 'precisa da sua decisão';
  if (step.status === 'failed') return 'falhou';
  return '';
}

const dateText = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

const appliedText = computed(() => {
  const applied = agent.run.value?.applied ?? [];
  const risks = applied.filter((a) => a.startsWith('risk:')).length;
  const parts = [
    applied.includes('smart') && 'SMART',
    applied.includes('wbs') && 'WBS',
    applied.includes('waves') && 'ondas',
    risks > 0 && `${risks} risco(s)`,
  ].filter(Boolean);
  return parts.length ? `gravados ${parts.join(', ')}` : 'nada foi gravado';
});

// ao abrir, retoma a execução que ficou em aberto no servidor (a aba pode ter sido fechada no meio)
watch(
  () => props.modelValue,
  (open) => {
    if (open && !agent.run.value) void agent.loadOpen();
  },
  { immediate: true },
);

async function approve() {
  if (await agent.approve()) emit('approved');
}

async function discard() {
  if (await agent.discard()) isOpen.value = false;
}

/** Fechar não cancela: a execução continua no servidor e a tela a retoma ao abrir de novo. */
function close() {
  if (agent.status.value === 'approved') agent.reset();
  isOpen.value = false;
}
</script>

<style scoped>
.agent-body {
  max-height: 68vh;
  overflow-y: auto;
}
.agent-progress {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.75rem;
}
.agent-progress .v-progress-linear {
  flex: 1;
}
.agent-budget {
  font-size: 0.75rem;
  color: #64748b;
  white-space: nowrap;
}
.agent-steps {
  list-style: none;
  margin: 0 0 0.75rem;
  padding: 0;
}
.agent-step {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.4rem;
  padding: 0.25rem 0;
  font-size: 0.85rem;
}
.agent-step-state {
  color: #64748b;
  font-size: 0.75rem;
}
.agent-step-notes {
  flex-basis: 100%;
  margin: 0 0 0.25rem 1.6rem;
  padding-left: 1rem;
  font-size: 0.78rem;
  color: #475569;
}
.agent-step-notes .is-warn {
  color: #b45309;
}
.agent-stop {
  background: #fffbeb;
  border-left: 4px solid #f59e0b;
  padding: 0.5rem 0.75rem;
  font-size: 0.85rem;
  margin-bottom: 0.75rem;
}
.agent-stop p {
  margin: 0;
}
.agent-section {
  border-top: 1px solid #e2e8f0;
  padding: 0.5rem 0;
}
.agent-text {
  margin: 0.25rem 0;
  font-size: 0.85rem;
}
.agent-meta {
  margin: 0.2rem 0;
  font-size: 0.78rem;
  color: #64748b;
}
.agent-warn {
  margin: 0.2rem 0;
  font-size: 0.8rem;
  color: #b45309;
}
.agent-wbs {
  max-height: 16rem;
  display: flex;
  flex-direction: column;
}
.agent-waves {
  margin: 0;
  padding-left: 1.25rem;
  font-size: 0.8rem;
  max-height: 9rem;
  overflow-y: auto;
}
.agent-risk {
  display: flex;
  align-items: baseline;
  gap: 0.4rem;
  font-size: 0.82rem;
  padding: 0.15rem 0;
}
.agent-sev {
  font-size: 0.68rem;
  text-transform: uppercase;
  padding: 0 0.35rem;
  border-radius: 4px;
  background: #e2e8f0;
}
.sev-alta {
  background: #fecaca;
}
.sev-média {
  background: #fde68a;
}
</style>
