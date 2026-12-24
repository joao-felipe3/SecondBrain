<template>
  <v-dialog v-model="isOpen" width="880" max-height="92vh" persistent>
    <v-card class="agent-card" data-testid="agent-dialog">
      <ArcaneConstellation :state="skyState" :still="still" />
      <span class="agent-corner agent-corner--tl" aria-hidden="true">❖</span>
      <span class="agent-corner agent-corner--tr" aria-hidden="true">❖</span>
      <span class="agent-corner agent-corner--bl" aria-hidden="true">❖</span>
      <span class="agent-corner agent-corner--br" aria-hidden="true">❖</span>
      <v-card-title class="agent-title d-flex align-center justify-space-between">
        <span>🔮 Montar o plano com o agente</span>
        <span class="d-flex align-center">
          <button type="button" class="agent-motion" data-testid="agent-motion" @click="toggleStill">
            {{ still ? '▶ Animar' : '⏸ Pausar animação' }}
          </button>
          <v-btn
            icon="mdi-close"
            variant="text"
            class="agent-close"
            data-testid="agent-close"
            @click="close"
          />
        </span>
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
        <div v-if="!agent.run.value" class="agent-parchment" data-testid="agent-intro">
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
            v-model="agent.options.value.useAutonomousResearch"
            density="compact"
            hide-details
            label="Modo Pesquisa Autônoma: buscar pilares, marcos e fontes para o caderno do projeto"
            data-testid="agent-opt-autonomous-research"
          />
          <p v-if="agent.options.value.useAutonomousResearch" class="agent-meta agent-research-cost">
            Até 15 buscas focadas por projeto ao dia e por execução, e até 50 páginas candidatas,
            baixadas em grupos de 3. As fontes só entram na busca do projeto se você as aprovar. O modelo
            configurado pode afetar o uso de créditos.
          </p>
          <v-checkbox
            v-if="agent.options.value.useAutonomousResearch"
            v-model="agent.options.value.useDeepResearch"
            density="compact"
            hide-details
            class="pl-4"
            :disabled="!agent.deepStatus.value?.available"
            label="Pesquisa Profunda: um dossiê do modelo de deep research, no lugar das 15 buscas"
            data-testid="agent-opt-deep-research"
          />
          <p
            v-if="agent.options.value.useAutonomousResearch && agent.deepStatus.value"
            class="agent-meta agent-research-cost pl-4"
            data-testid="agent-deep-note"
          >
            <template v-if="agent.deepStatus.value.available">
              Costuma levar até 20 minutos (no máximo 60) e pode custar até perto de US$
              {{ agent.deepStatus.value.estimatedUsd }}. Você pode fechar esta janela enquanto espera.
            </template>
            <template v-else>{{ agent.deepStatus.value.reason }}</template>
          </p>
          <v-checkbox
            v-model="agent.options.value.calibrate"
            density="compact"
            hide-details
            label="Calibrar as horas com quanto tempo executores reais levam (pesquisa na web, usa o modelo forte)"
            data-testid="agent-opt-calibrate"
          />
          <AgentQuestions :interview="interview" />
        </div>

        <!-- Progresso por etapa -->
        <div v-else>
          <div
            v-if="agent.offline.value"
            class="agent-stop agent-offline"
            role="status"
            data-testid="agent-offline"
          >
            <p>
              Sem conexão com o servidor. O que as etapas prontas produziram está guardado lá, e esta
              tela continua tentando: quando ele voltar, ela se atualiza sozinha.
            </p>
          </div>
          <AgentRitual :run="agent.run.value" :still="still" :offline="agent.offline.value" />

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
            <p v-else>
              Uma etapa falhou. O que já foi feito está guardado: tente de novo a partir dela, ou
              descarte.
            </p>
          </div>

          <!-- Rascunho pronto: revisão por seção -->
          <div
            v-if="agent.isReady.value"
            class="agent-review agent-parchment"
            data-testid="agent-review"
          >
            <section
              v-if="agent.autonomousResearch.value"
              class="agent-section agent-research-pack"
              data-testid="agent-autonomous-research"
            >
              <strong>🔎 Trilha e fontes de referência</strong>
              <p class="agent-meta">
                {{
                  agent.autonomousResearch.value.cached
                    ? 'Pesquisa reaproveitada do cache.'
                    : 'Pesquisa recente.'
                }}
                Marque as páginas que quer indexar no caderno e usar nas próximas conversas.
                <template v-if="recommendedCount">
                  As {{ recommendedCount }} primeiras são as principais para o seu objetivo.
                </template>
              </p>
              <ResearchText :text="agent.autonomousResearch.value.summary" />
              <ul v-if="agent.autonomousResearch.value.sources?.length" class="agent-source-list">
                <li v-for="source in visibleAutonomousSources" :key="source.url">
                  <label class="agent-source-choice" :data-indexable="Boolean(source.text)">
                    <input
                      type="checkbox"
                      data-testid="agent-web-source"
                      :disabled="!source.text"
                      :checked="agent.selectedWebSources.value.includes(source.url)"
                      @change="agent.toggleWebSource(source.url)"
                    />
                    <span>
                      <a :href="source.url" target="_blank" rel="noopener noreferrer">{{
                        source.title
                      }}</a>
                      <span v-if="source.recommended" class="agent-source-main">principal</span>
                      <span v-if="source.error" class="agent-meta">
                        — não foi possível indexar esta página: {{ source.error }}</span
                      >
                    </span>
                  </label>
                  <details v-if="source.text" class="agent-source-preview">
                    <summary>Prévia do conteúdo que será indexado</summary>
                    <p>{{ source.text.slice(0, 800) }}{{ source.text.length > 800 ? '…' : '' }}</p>
                  </details>
                </li>
              </ul>
              <p v-else class="agent-meta">A busca não retornou páginas para indexar.</p>
              <button
                v-if="autonomousSourceCount > initialSources"
                type="button"
                class="agent-source-toggle"
                data-testid="agent-source-toggle"
                :aria-expanded="showAllAutonomousSources"
                @click="showAllAutonomousSources = !showAllAutonomousSources"
              >
                {{
                  showAllAutonomousSources
                    ? 'Mostrar menos fontes'
                    : `Mostrar mais ${autonomousSourceCount - initialSources} fontes`
                }}
              </button>
            </section>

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

            <section
              v-if="agent.run.value.draft.wbsThemeMap"
              class="agent-section agent-theme-map"
              data-testid="agent-wbs-theme-map"
            >
              <strong>🧭 Mapa de temas e marcos</strong>
              <p class="agent-meta">
                Etapa 1 da WBS. A frequência e o peso vêm dos tópicos extraídos das provas; a etapa
                seguinte usa este mapa para ordenar os pacotes e distribuir as horas.
              </p>
              <ul class="agent-theme-list">
                <li v-for="theme in agent.run.value.draft.wbsThemeMap.themes" :key="theme.name">
                  <strong>{{ theme.name }}</strong>
                  <span v-if="theme.examFrequency">
                    · {{ theme.examFrequency }} ocorrência(s), {{ theme.weightPercent }}% das provas
                  </span>
                  <span v-else>· sem frequência registrada em provas</span>
                  <p>{{ theme.rationale }}</p>
                </li>
              </ul>
              <ol class="agent-milestone-list">
                <li
                  v-for="milestone in agent.run.value.draft.wbsThemeMap.milestones"
                  :key="milestone.order"
                >
                  <strong>{{ milestone.name }}</strong> — {{ milestone.outcome }}
                </li>
              </ol>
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
              <p
                v-if="hasPlan && agent.approveWbs.value"
                class="agent-warn"
                data-testid="agent-replaces-wbs"
              >
                Este projeto já tem uma WBS. Aprovar troca os pacotes atuais por estes. As tarefas já
                criadas continuam no projeto, mas perdem a ligação com os pacotes antigos.
              </p>
              <div class="agent-wbs">
                <WbsReviewPanel :nodes="agent.wbsNodes.value" @update:nodes="agent.editWbs" />
              </div>
            </section>

            <AgentJourneyReview
              v-if="agent.journey.value"
              v-model="agent.approveJourney.value"
              :journey="agent.journey.value"
              :alerts="agent.balanceAlerts.value"
              :disabled="!agent.approveWbs.value"
            />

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

            <section
              v-if="agent.risks.value.length || agent.existingRisks.value.length"
              class="agent-section"
            >
              <strong>⚠️ Riscos novos (escolha os que entram no projeto)</strong>
              <p v-if="!agent.risks.value.length" class="agent-meta" data-testid="agent-no-new-risks">
                Nenhum risco novo: o que o agente viu já está no registro.
              </p>
              <details v-if="agent.existingRisks.value.length" data-testid="agent-existing-risks">
                <summary class="agent-meta">
                  {{ agent.existingRisks.value.length }} já registrados (continuam como estão)
                </summary>
                <ul class="agent-waves">
                  <li v-for="(risk, i) in agent.existingRisks.value" :key="i">
                    {{ risk.description }} <span class="agent-meta">({{ risk.status }})</span>
                  </li>
                </ul>
              </details>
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
            variant="flat"
            class="guild-btn guild-btn--gold"
            prepend-icon="mdi-robot"
            :loading="agent.busy.value"
            data-testid="agent-start"
            @click="agent.start(interview.answers.value)"
          >
            Montar o plano
          </v-btn>
        </template>
        <template v-else-if="agent.isStopped.value">
          <v-btn
            v-if="agent.status.value === 'needs_attention'"
            variant="flat"
            class="guild-btn guild-btn--wood"
            :disabled="agent.busy.value"
            data-testid="agent-accept"
            @click="agent.resume(true)"
          >
            Seguir assim mesmo
          </v-btn>
          <v-btn
            variant="flat"
            class="guild-btn guild-btn--gold"
            :loading="agent.busy.value"
            data-testid="agent-resume"
            @click="agent.resume(false)"
          >
            {{
              ['needs_attention', 'failed'].includes(agent.status.value ?? '')
                ? 'Tentar de novo'
                : 'Continuar'
            }}
          </v-btn>
        </template>
        <v-btn
          v-else-if="agent.isReady.value"
          variant="flat"
          class="guild-btn guild-btn--gold"
          :disabled="!agent.canApprove.value"
          :loading="agent.busy.value"
          data-testid="agent-approve"
          @click="approve"
        >
          {{ hasPlan && agent.approveWbs.value ? 'Aprovar e trocar a WBS' : 'Aprovar plano' }}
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
import { computed, onMounted, ref, watch } from 'vue';
import ArcaneConstellation from '~/features/projects/components/ArcaneConstellation.vue';
import AgentJourneyReview from '~/features/projects/components/AgentJourneyReview.vue';
import AgentQuestions from '~/features/projects/components/AgentQuestions.vue';
import { useAgentQuestions } from '~/features/projects/composables/useAgentQuestions';
import AgentRitual from '~/features/projects/components/AgentRitual.vue';
import ResearchText from '~/features/projects/components/ResearchText.vue';
import WbsReviewPanel from '~/features/projects/components/WbsReviewPanel.vue';
import { webLinks } from '~/features/projects/composables/usePlanResearch';
import type { AutonomousResearchSource } from '~/features/projects/composables/useAgentRun';
import { useAgentRun } from '~/features/projects/composables/useAgentRun';

const props = defineProps<{
  modelValue: boolean;
  projectId: string;
  /** O projeto já tem WBS: aprovar a do agente substitui os pacotes dela */
  hasPlan?: boolean;
}>();
const INITIAL_VISIBLE_SOURCES = 6;
const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
  (e: 'approved'): void;
}>();

const agent = useAgentRun(() => props.projectId);
const interview = useAgentQuestions(() => props.projectId);
const showAllAutonomousSources = ref(false);
/** As principais (3 a 5) vêm primeiro do servidor; sem elas, as seis primeiras. */
const recommendedCount = computed(
  () =>
    (agent.autonomousResearch.value?.sources ?? []).filter(
      (source: AutonomousResearchSource) => source.recommended,
    ).length,
);
const initialSources = computed(() => recommendedCount.value || INITIAL_VISIBLE_SOURCES);
const autonomousSourceCount = computed(() => agent.autonomousResearch.value?.sources?.length ?? 0);
const visibleAutonomousSources = computed(() => {
  const sources = webLinks<AutonomousResearchSource>(agent.autonomousResearch.value?.sources);
  return showAllAutonomousSources.value ? sources : sources.slice(0, initialSources.value);
});

const isOpen = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
});

// A animação vale mesmo com "reduzir movimento" no sistema (decisão do usuário); o botão pausa e a escolha fica salva
const MOTION_KEY = 'agent-dialog-motion';
const still = ref(false);
onMounted(() => (still.value = localStorage.getItem(MOTION_KEY) === 'off'));
function toggleStill() {
  still.value = !still.value;
  localStorage.setItem(MOTION_KEY, still.value ? 'off' : 'on');
}

// o que a constelação do fundo precisa saber da execução
const skyState = computed(() => ({
  status: agent.run.value?.status ?? 'idle',
  steps: (agent.run.value?.steps ?? []).map((s) => ({ id: s.id, status: s.status })),
}));

const dateText = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

const appliedText = computed(() => {
  const applied = agent.run.value?.applied ?? [];
  const risks = applied.filter((a) => a.startsWith('risk:')).length;
  const pages = applied.filter((a) => a.startsWith('web-source:')).length;
  const parts = [
    applied.includes('smart') && 'SMART',
    applied.includes('wbs') && 'WBS',
    applied.includes('journey') && 'vínculos da jornada',
    applied.includes('waves') && 'ondas',
    risks > 0 && `${risks} risco(s)`,
    pages > 0 && `${pages} fonte(s) da web`,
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

// a opção da Pesquisa Profunda só aparece com a Autônoma ligada: aí se pergunta se ela cabe no gasto de hoje
watch(
  () => agent.options.value.useAutonomousResearch,
  (on) => {
    if (on) void agent.loadDeepStatus();
    else agent.options.value.useDeepResearch = false;
  },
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

<style scoped src="./AgentRunDialog.css"></style>
