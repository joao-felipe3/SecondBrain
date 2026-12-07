<template>
  <!-- Riscos ocupam as duas folhas (o painel EVM saiu: a Curva S está em "Ritmo & Prazo") -->
  <v-sheet class="page-container risk-spread" elevation="0" color="transparent" @click.stop>
    <v-sheet class="page risk-page" elevation="0" color="transparent" @click.stop>
      <h3 class="page-title">⚠️ Registro de Riscos</h3>

      <v-alert
        v-if="feedback"
        :type="feedback.type"
        variant="tonal"
        density="compact"
        closable
        class="risk-feedback"
        @click:close="feedback = null"
      >
        {{ feedback.text }}
      </v-alert>

      <PlanResearchPanel
        v-if="projectId"
        v-model="useResearch"
        start-collapsed
        title="🌐 Riscos reais (pesquisa na web)"
        hint="Opcional. A IA busca na web os motivos mais comuns de desistência e falha em projetos como o seu, e a próxima avaliação de riscos parte deles (1 pesquisa por dia por projeto)."
        use-label="Usar esta pesquisa ao avaliar os riscos"
        :research="research"
        :researching="researching"
        :error="researchError"
        :disabled="assessing"
        @run="runResearch('')"
      />

      <RiskLedger
        v-if="projectId"
        :items="items"
        :assessing="assessing"
        @assess="assessRisks"
        @decide="deciding = $event"
        @act-now="actNow"
        @check="onCheck"
        @resolve="resolveRisk"
        @delete-risk="deleteRisk"
      />

      <RiskResponseDialog
        v-if="projectId"
        :project-id="projectId"
        :risk="deciding"
        :packages="board?.packages ?? []"
        :weekly-hours="board?.weeklyHours ?? null"
        @close="deciding = null"
        @done="onResponded"
      />
    </v-sheet>
  </v-sheet>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useApi } from '~/composables/api';
import PlanResearchPanel from '~/features/projects/components/PlanResearchPanel.vue';
import { usePlanResearch } from '~/features/projects/composables/usePlanResearch';
import RiskLedger from '~/features/projects/components/sections/RiskLedger.vue';
import RiskResponseDialog from '~/features/projects/components/dialogs/RiskResponseDialog.vue';
import type { Risk, RiskBoard } from '~/features/projects/composables/useRisks';
import type { Project } from '~/models/Project';

const props = defineProps<{
  project: Project;
  editing: boolean;
}>();

const board = ref<RiskBoard | null>(null);
const assessing = ref(false);
// Pré-mortem com pesquisa real: opcional, entra na próxima avaliação de riscos
const { research, researching, researchError, useResearch, runResearch } = usePlanResearch(
  () => String((props.project as Record<string, any> | null)?._id ?? ''),
  'premortem',
);
const deciding = ref<Risk | null>(null);
const feedback = ref<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

const items = computed(() => board.value?.items ?? []);
const projectId = computed(() => {
  const p = props.project as Record<string, any> | null;
  return String(p?._id ?? p?.id ?? '');
});

const base = () => `/projects/${projectId.value}`;
const fail = (text: string) => (feedback.value = { type: 'error', text });

async function loadBoard() {
  if (!projectId.value) return;
  const { data, error } = await useApi(`${base()}/risks/board`).get();
  if (!error && data) board.value = data as RiskBoard;
}

// O contexto do projeto (SMART, ondas, pacotes, ritmo) é montado no backend: nada de texto fixo aqui
async function assessRisks() {
  if (!projectId.value) return;
  assessing.value = true;
  feedback.value = null;
  try {
    const { data, error } = await useApi(`${base()}/assess-risks`).post(
      useResearch.value ? { useResearch: true } : {},
    );
    if (error) {
      fail('Não foi possível avaliar os riscos agora.');
      return;
    }
    if (Array.isArray(data) && data.length === 0) {
      feedback.value = {
        type: 'info',
        text: 'A IA não sugeriu riscos desta vez. Os riscos atuais foram mantidos.',
      };
    }
    await loadBoard();
  } finally {
    assessing.value = false;
  }
}

/** Chama uma ação e recarrega o quadro; devolve se deu certo */
async function run(call: () => Promise<{ error: unknown }>, errorText: string) {
  feedback.value = null;
  const { error } = await call();
  if (error) {
    fail(errorText);
    return false;
  }
  await loadBoard();
  return true;
}

async function actNow(riskId: string) {
  const ok = await run(
    () => useApi(`${base()}/risks/${riskId}/respond`).post({ response: 'once' }),
    'Não foi possível criar a tarefa.',
  );
  if (ok) feedback.value = { type: 'success', text: 'Tarefa criada na onda atual.' };
}

const onCheck = (p: { riskId: string; happened: boolean }) =>
  run(
    () => useApi(`${base()}/risks/${p.riskId}/check`).post({ happened: p.happened }),
    'Não foi possível salvar a resposta.',
  );

const resolveRisk = (riskId: string) =>
  run(
    () => useApi(`${base()}/risks/${riskId}`).patch({ status: 'resolvido' }),
    'Não foi possível marcar como resolvido.',
  );

const deleteRisk = (riskId: string) =>
  run(() => useApi(`${base()}/risks/${riskId}`).remove(), 'Não foi possível excluir o risco.');

async function onResponded(message: string) {
  deciding.value = null;
  await loadBoard();
  feedback.value = { type: 'success', text: message };
}

onMounted(loadBoard);
watch(projectId, () => {
  board.value = null;
  deciding.value = null;
  feedback.value = null;
  loadBoard();
});
</script>

<style scoped>
/* Folha dupla presa à altura do livro, conteúdo empilhado do topo (o .page global é uma grade
   "1fr auto" que esticava o título até o meio da folha) */
.risk-spread {
  position: absolute;
  inset: 0;
  display: flex;
  gap: 1rem;
  padding: 0.5rem;
  height: auto;
  min-height: 0;
}

/* sem a linha da lombada atravessando os cartões */
.risk-spread::before {
  display: none;
}

.page.risk-page {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  height: 100%;
  min-height: 0;
  padding: 0.6rem 0.8rem;
  overflow-y: auto;
  overflow-x: hidden;
  text-align: left;
  background: rgba(255, 255, 255, 0.9);
  border-radius: 8px;
  box-sizing: border-box;
}

.page.risk-page > * {
  flex-shrink: 0;
}

.page-title {
  margin: 0;
  font-size: 1.1rem;
}

.risk-feedback {
  font-size: 0.88rem;
}
</style>
