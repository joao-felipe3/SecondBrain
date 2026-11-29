<template>
  <v-sheet class="page-container risk-spread" elevation="0" color="transparent" @click.stop>
    <v-sheet class="page risk-page left-page" elevation="0" color="transparent" @click.stop>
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

      <RiskLedger
        v-if="projectId"
        :risks="risks"
        :assessing="assessing"
        :creating-task-for="creatingTaskFor"
        @assess="assessRisks"
        @update-status="onUpdateStatus"
        @create-task="createTask"
        @delete-risk="deleteRisk"
      />
    </v-sheet>

    <v-sheet class="page risk-page right-page" elevation="0" color="transparent" @click.stop>
      <h3 class="page-title">📊 EVM e Performance</h3>
      <EVMDashboard
        v-if="projectId"
        :project-id="projectId"
        :planned-hours="project.plannedHours || 0"
      />
      <v-alert v-else type="info" variant="tonal" density="comfortable">
        Selecione um projeto valido para carregar o dashboard EVM.
      </v-alert>
    </v-sheet>
  </v-sheet>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useApi } from '~/composables/api';
import RiskLedger from '../sections/RiskLedger.vue';
import EVMDashboard from '../sections/EVMDashboard.vue';
import type { Risk } from '~/composables/features/useRisks';
import type { Project } from '~/models/Project';

const props = defineProps<{
  project: Project;
  editing: boolean;
}>();

const risks = ref<Risk[]>([]);
const assessing = ref(false);
const creatingTaskFor = ref<string | null>(null);
const feedback = ref<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

const projectId = computed(() => {
  const p = props.project as Record<string, any> | null;
  return String(p?._id ?? p?.id ?? '');
});

const base = () => `/projects/${projectId.value}`;

async function loadRisks() {
  if (!projectId.value) return;
  const { data, error } = await useApi(`${base()}/risks`).get();
  if (!error && Array.isArray(data)) risks.value = data as Risk[];
}

// O contexto do projeto (SMART, ondas, pacotes, ritmo) é montado no backend: nada de texto fixo aqui
async function assessRisks() {
  if (!projectId.value) return;
  assessing.value = true;
  feedback.value = null;
  try {
    const { data, error } = await useApi(`${base()}/assess-risks`).post({});
    if (error) {
      feedback.value = { type: 'error', text: 'Não foi possível avaliar os riscos agora.' };
      return;
    }
    if (Array.isArray(data) && data.length === 0) {
      feedback.value = {
        type: 'info',
        text: 'A IA não sugeriu riscos desta vez. Os riscos atuais foram mantidos.',
      };
    }
    await loadRisks();
  } finally {
    assessing.value = false;
  }
}

async function onUpdateStatus(payload: { riskId: string; status: string }) {
  const { error } = await useApi(`${base()}/risks/${payload.riskId}`).patch({ status: payload.status });
  if (error) return;
  const risk = risks.value.find((r) => r._id === payload.riskId);
  if (risk) risk.status = payload.status as Risk['status'];
}

/** "Virar tarefa": a ação de mitigação entra como micro-tarefa da onda atual */
async function createTask(riskId: string) {
  creatingTaskFor.value = riskId;
  feedback.value = null;
  try {
    const { data, error } = await useApi(`${base()}/risks/${riskId}/task`).post({});
    if (error || !data) {
      feedback.value = { type: 'error', text: 'Não foi possível criar a tarefa.' };
      return;
    }
    const result = data as { taskId: string; waveNumber: number | null };
    const risk = risks.value.find((r) => r._id === riskId);
    if (risk) {
      risk.taskId = result.taskId;
      risk.status = 'mitigando';
    }
    feedback.value = {
      type: 'success',
      text: result.waveNumber
        ? `Tarefa criada na Onda ${result.waveNumber}. Ela já aparece no mural.`
        : 'Tarefa criada. Ela já aparece no mural.',
    };
  } finally {
    creatingTaskFor.value = null;
  }
}

async function deleteRisk(riskId: string) {
  const { error } = await useApi(`${base()}/risks/${riskId}`).remove();
  if (!error) risks.value = risks.value.filter((r) => r._id !== riskId);
}

onMounted(loadRisks);
watch(projectId, () => {
  risks.value = [];
  feedback.value = null;
  loadRisks();
});
</script>

<style scoped>
/* Duas folhas presas à altura do livro, conteúdo empilhado do topo (o .page global é uma grade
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
