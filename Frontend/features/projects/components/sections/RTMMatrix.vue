<template>
  <v-card elevation="1" class="mb-4 pa-0">
    <v-card-text v-if="!loading">
      <!-- Empty State -->
      <div v-if="!matrixData || matrixData.requirements.length === 0" class="text-center py-4">
        <v-icon size="48" color="grey">mdi-information</v-icon>
        <p class="text-medium-emphasis mt-2">
          Nenhum item da jornada definido. Crie um objetivo e gere a jornada automaticamente.
        </p>
        <v-btn
          color="primary"
          variant="tonal"
          size="small"
          class="mt-3"
          :loading="autoGenerating"
          :disabled="autoGenerating"
          @click="autoGenerateRequirements"
        >
          Gerar Jornada com IA
        </v-btn>
        <p v-if="autoGenerating" class="text-caption text-medium-emphasis mt-2 mb-0">
          A IA está montando a jornada e vinculando os itens aos pacotes da WBS (pode levar alguns
          segundos)...
        </p>
        <v-alert
          v-if="feedback"
          :type="feedback.type"
          variant="tonal"
          density="compact"
          class="mt-3 text-left"
          closable
          @click:close="feedback = null"
        >
          {{ feedback.text }}
        </v-alert>
      </div>

      <!-- Matrix View -->
      <div v-else class="rtm-container">
        <!-- Resumo: escopo coberto pela WBS e andamento nas ondas -->
        <v-card variant="tonal" :color="matrixData.validation.isValid ? 'success' : 'info'">
          <v-card-text
            class="summary-text"
            role="button"
            :aria-expanded="expandedValidation"
            @click="expandedValidation = !expandedValidation"
          >
            <div class="d-flex align-center flex-wrap ga-2">
              <v-icon :color="getValidationColor()">{{ getValidationIcon() }}</v-icon>
              <strong>Escopo coberto pela WBS: {{ matrixData.validation.coverage }}%</strong>
              <span
                v-for="chip in summaryChips"
                :key="chip.status"
                class="summary-chip"
                :class="`is-${chip.status}`"
              >
                {{ chip.count }} {{ chip.label }}
              </span>
              <v-spacer />
              <v-icon :class="{ 'rotate-180': expandedValidation }">mdi-chevron-down</v-icon>
            </div>

            <div v-if="expandedValidation" class="summary-details">
              <p class="mb-1">
                A cobertura conta os itens que algum pacote da WBS executa. Itens em ondas futuras não
                são lacunas: no planejamento em ondas, as tarefas só nascem quando a onda chega ao
                horizonte.
              </p>
              <ul v-if="matrixData.validation.risks.length" class="mb-0">
                <li v-for="risk in matrixData.validation.risks" :key="risk">{{ risk }}</li>
              </ul>
            </div>
          </v-card-text>
        </v-card>

        <v-alert
          v-if="feedback"
          :type="feedback.type"
          variant="tonal"
          density="compact"
          closable
          @click:close="feedback = null"
        >
          {{ feedback.text }}
        </v-alert>

        <!-- Matrix Table -->
        <div class="table-container">
          <div class="text-subtitle-2 font-weight-bold mb-2">Jornada × Pacotes da WBS × Ondas</div>

          <v-table class="rtm-table">
            <thead>
              <tr>
                <th style="min-width: 150px; text-align: center">Item da Jornada</th>
                <th style="width: 100px; text-align: center">Nível</th>
                <th style="width: 30%; text-align: center">Pacotes da WBS</th>
                <th style="width: 170px; text-align: center">Andamento</th>
                <th style="width: 44px"></th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="req in paginatedRequirements"
                :key="req.id"
                :class="{ 'unmapped-row': req.scope?.status === 'unscoped' }"
              >
                <td class="requirement-cell">
                  <div class="requirement-wrapper">
                    <div class="font-weight-medium truncate-text" :title="req.description">
                      {{ req.description }}
                    </div>
                  </div>
                </td>

                <td class="text-center compact-cell">
                  <v-chip
                    size="small"
                    variant="tonal"
                    :color="getTypeColor(req.kind || req.type)"
                    class="compact-chip"
                    label
                  >
                    {{ getRequirementLevelLabel(req) }}
                  </v-chip>
                </td>

                <td class="compact-cell">
                  <button
                    type="button"
                    class="packages-cell"
                    :title="packagesTitle(req)"
                    @click="openPackagesDialog(req)"
                  >
                    <span v-if="req.scope?.packageNames?.length" class="packages-names">
                      {{ req.scope.packageNames.join(' · ') }}
                    </span>
                    <span v-else class="packages-empty">Vincular pacote</span>
                    <v-icon size="16" class="packages-edit">mdi-pencil-outline</v-icon>
                  </button>
                </td>

                <td class="text-center compact-cell">
                  <v-chip
                    size="small"
                    variant="tonal"
                    :color="scopeBadge(req.scope).color"
                    :prepend-icon="scopeBadge(req.scope).icon"
                    :title="scopeBadge(req.scope).hint"
                    class="compact-chip"
                  >
                    {{ scopeBadge(req.scope).label }}
                  </v-chip>
                </td>

                <td class="text-center compact-cell">
                  <v-btn
                    icon="mdi-delete"
                    size="small"
                    variant="text"
                    color="error"
                    aria-label="Excluir item da jornada"
                    :loading="deletingRequirementId === req.id"
                    :disabled="busy || deletingRequirementId !== null"
                    @click.stop="deleteRequirement(req.id)"
                  />
                </td>
              </tr>
            </tbody>
          </v-table>

          <!-- Pagination -->
          <div v-if="totalPages > 1" class="d-flex justify-center pagination-container">
            <v-pagination
              v-model="currentPage"
              :length="totalPages"
              :total-visible="6"
              color="primary"
            />
          </div>
        </div>

        <!-- Actions -->
        <v-card-actions class="actions-row">
          <v-btn
            v-if="unscopedCount > 0"
            color="success"
            variant="tonal"
            prepend-icon="mdi-plus-box-multiple"
            :loading="creatingPackages"
            :disabled="busy"
            class="expand-btn"
            @click="createMissingPackages"
          >
            <span class="btn-text">Criar pacotes p/ itens fora do escopo ({{ unscopedCount }})</span>
          </v-btn>
          <v-btn
            color="info"
            variant="tonal"
            prepend-icon="mdi-link-variant"
            :loading="linking"
            :disabled="busy"
            class="expand-btn"
            @click="linkToWbs"
          >
            <span class="btn-text">Vincular à WBS (IA)</span>
          </v-btn>
          <v-btn
            color="primary"
            variant="tonal"
            prepend-icon="mdi-refresh"
            :disabled="busy"
            class="expand-btn"
            @click="loadMatrix"
          >
            <span class="btn-text">Atualizar</span>
          </v-btn>
          <v-btn
            color="primary"
            variant="tonal"
            prepend-icon="mdi-lightbulb"
            :loading="autoGenerating"
            :disabled="busy"
            class="expand-btn"
            @click="autoGenerateRequirements"
          >
            <span class="btn-text">Gerar jornada de novo</span>
          </v-btn>
          <v-btn
            color="error"
            variant="tonal"
            prepend-icon="mdi-delete"
            :disabled="busy"
            class="expand-btn"
            @click="deleteAllRequirements"
          >
            <span class="btn-text">Limpar jornada</span>
          </v-btn>
        </v-card-actions>
      </div>
    </v-card-text>

    <!-- Loading -->
    <v-card-text v-else class="text-center py-8">
      <v-progress-circular indeterminate color="primary" />
      <p class="text-medium-emphasis mt-2">Carregando matriz da jornada...</p>
    </v-card-text>
  </v-card>

  <!-- Dialog: pacotes da WBS de um item -->
  <v-dialog v-model="packagesDialog" max-width="640" scrollable>
    <v-card v-if="editingRequirement">
      <v-card-title class="d-flex align-center pa-3">
        <div class="text-h6 flex-grow-1 text-truncate" :title="editingRequirement.description">
          {{ editingRequirement.description }}
        </div>
        <v-btn icon="mdi-close" variant="text" size="small" @click="packagesDialog = false" />
      </v-card-title>
      <v-divider />
      <v-card-text class="py-3">
        <p class="text-body-2 mb-2">Quais pacotes da WBS executam este item?</p>
        <p v-if="inheritedNames.length" class="text-caption text-medium-emphasis mb-2">
          Já coberto pelos itens filhos: {{ inheritedNames.join(' · ') }}
        </p>
        <p v-if="!matrixData?.packages.length" class="text-medium-emphasis">
          O projeto ainda não tem WBS. Gere a EAP para vincular a jornada aos pacotes.
        </p>
        <v-text-field
          v-else
          v-model="packageSearch"
          density="compact"
          prepend-inner-icon="mdi-magnify"
          placeholder="Filtrar pacotes"
          hide-details
          clearable
          class="mb-2"
        />
        <div class="package-options">
          <v-checkbox
            v-for="pkg in filteredPackages"
            :key="pkg.id"
            v-model="selectedPackageIds"
            :value="pkg.id"
            density="compact"
            hide-details
          >
            <template #label>
              <span class="package-option">
                <span>{{ pkg.name }}</span>
                <small>{{ pkg.path }} · {{ pkg.estimatedHours }}h</small>
              </span>
            </template>
          </v-checkbox>
        </div>
      </v-card-text>
      <v-divider />
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="packagesDialog = false">Cancelar</v-btn>
        <v-btn color="primary" variant="flat" :loading="savingPackages" @click="savePackages">
          Salvar vínculo
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useApi } from '~/composables/api';
import { askConfirm } from '~/composables/ui/useConfirm';
import {
  scopeBadge,
  scopeSummary,
  type JourneyScope,
  type JourneyScopeStatus,
} from '~/features/projects/composables/useJourneyScope';

interface Requirement {
  id: string;
  description: string;
  type: string;
  kind?: 'objective' | 'habit' | 'stage' | 'action' | string;
  parentItemId?: string;
  hierarchyLevel?: number;
  status: string;
  scope?: JourneyScope;
}

interface WbsPackage {
  id: string;
  name: string;
  path: string;
  estimatedHours: number;
}

interface MatrixData {
  requirements: Requirement[];
  packages: WbsPackage[];
  validation: {
    isValid: boolean;
    coverage: number;
    unmappedRequirements: string[];
    dueRequirements?: string[];
    risks: string[];
  };
}

const props = defineProps<{
  projectId: string;
  smartObjective?: any;
}>();

// A página usa a mesma resposta para o painel "Equilíbrio da Jornada" (sem buscar de novo)
const emit = defineEmits<{
  loaded: [payload: { requirements: Requirement[]; balance: unknown }];
}>();

// State
const expandedValidation = ref(false);
const currentPage = ref(1);
// A matriz ocupa as duas folhas do livro: cabem mais linhas por página
const itemsPerPage = 6;
const loading = ref(false);
const autoGenerating = ref(false);
const linking = ref(false);
const creatingPackages = ref(false);
const deletingRequirementId = ref<string | null>(null);
const matrixData = ref<MatrixData | null>(null);
/** Resultado da última ação (antes ia só para o console e os botões "não faziam nada") */
const feedback = ref<{ type: 'success' | 'info' | 'warning'; text: string } | null>(null);

const busy = computed(
  () => loading.value || autoGenerating.value || linking.value || creatingPackages.value,
);

// Dialog de pacotes
const packagesDialog = ref(false);
const editingRequirement = ref<Requirement | null>(null);
const selectedPackageIds = ref<string[]>([]);
const packageSearch = ref('');
const savingPackages = ref(false);

const STATUS_LABELS: Record<JourneyScopeStatus, string> = {
  unscoped: 'fora do escopo',
  unplanned: 'sem onda',
  due: 'a detalhar',
  planned: 'planejados',
  in_progress: 'em execução',
  done: 'concluídos',
};

const summaryChips = computed(() => {
  const counts = scopeSummary((matrixData.value?.requirements || []).map((r) => r.scope));
  return (Object.keys(STATUS_LABELS) as JourneyScopeStatus[])
    .filter((status) => counts[status] > 0)
    .map((status) => ({ status, count: counts[status], label: STATUS_LABELS[status] }));
});

const unscopedCount = computed(() => matrixData.value?.validation.unmappedRequirements.length || 0);

const getValidationColor = () => {
  if (!matrixData.value) return 'grey';
  if (matrixData.value.validation.isValid) return 'success';
  if (matrixData.value.validation.coverage >= 80) return 'warning';
  return 'error';
};

const getValidationIcon = () => {
  if (!matrixData.value) return 'mdi-information';
  if (matrixData.value.validation.isValid) return 'mdi-check-circle';
  if (matrixData.value.validation.coverage >= 80) return 'mdi-alert-circle';
  return 'mdi-alert-octagon';
};

const paginatedRequirements = computed(() => {
  if (!matrixData.value) return [];
  const startIndex = (currentPage.value - 1) * itemsPerPage;
  return matrixData.value.requirements.slice(startIndex, startIndex + itemsPerPage);
});

const totalPages = computed(() =>
  matrixData.value ? Math.ceil(matrixData.value.requirements.length / itemsPerPage) : 0,
);

const filteredPackages = computed(() => {
  const all = matrixData.value?.packages || [];
  const q = packageSearch.value?.trim().toLowerCase();
  return q ? all.filter((p) => p.path.toLowerCase().includes(q)) : all;
});

/** Pacotes que o item já tem por herança dos filhos (não dele mesmo) */
const inheritedNames = computed(() => {
  const scope = editingRequirement.value?.scope;
  if (!scope) return [];
  const own = new Set(scope.ownPackageIds);
  return scope.packageIds
    .map((id, i) => (own.has(id) ? '' : scope.packageNames[i] || ''))
    .filter(Boolean);
});

const packagesTitle = (req: Requirement) =>
  req.scope?.packageNames?.length
    ? `${req.scope.packageNames.join('\n')}\n(clique para editar)`
    : 'Nenhum pacote executa este item: clique para vincular';

// Methods
const loadMatrix = async () => {
  if (!props.projectId) return;

  loading.value = true;
  try {
    const { get } = useApi(`/projects/${props.projectId}/rtm-matrix`);
    const { data, error } = await get();

    if (error) {
      console.error('Erro ao carregar matriz da jornada:', error);
      return;
    }

    if (data && data.success) {
      matrixData.value = {
        requirements: data.requirements || [],
        packages: data.packages || [],
        validation: data.validation,
      };
      emit('loaded', { requirements: data.requirements || [], balance: data.balance ?? null });
      if (currentPage.value > Math.max(1, totalPages.value)) currentPage.value = 1;
    }
  } catch (err) {
    console.error('Erro buscando matriz da jornada:', err);
  } finally {
    loading.value = false;
  }
};

const autoGenerateRequirements = async () => {
  if (!props.projectId) return;
  const existing = matrixData.value?.requirements.length || 0;
  if (existing > 0) {
    const ok = await askConfirm({
      title: 'Gerar a jornada de novo?',
      message: `Os ${existing} item(ns) atuais serão substituídos.`,
      confirmText: 'Gerar de novo',
      danger: true,
    });
    if (!ok) return;
  }

  autoGenerating.value = true;
  feedback.value = null;
  try {
    const { post } = useApi(`/projects/${props.projectId}/requirements/auto-generate`);
    const { data, error } = await post({ smartObjective: props.smartObjective, replace: true });

    if (error) {
      console.error('Erro ao gerar jornada:', error);
      feedback.value = {
        type: 'warning',
        text: 'Não foi possível falar com o servidor para gerar a jornada. Tente novamente.',
      };
      return;
    }

    // O backend responde 201 mesmo quando a IA não gera nada: { success: false, message | error }
    const result = (data ?? {}) as {
      success?: boolean;
      message?: string;
      error?: string;
      count?: number;
      scopeMessage?: string;
    };
    if (result.success === false) {
      feedback.value = {
        type: 'warning',
        text:
          result.message ||
          (result.error ? `A IA não conseguiu gerar a jornada: ${result.error}` : '') ||
          'A IA não gerou nenhum item da jornada. Tente novamente.',
      };
      return;
    }

    feedback.value = {
      type: 'success',
      text: [`Jornada gerada com ${result.count ?? 0} item(ns).`, result.scopeMessage]
        .filter(Boolean)
        .join(' '),
    };
    await loadMatrix();
  } catch (err) {
    console.error('Erro gerando jornada:', err);
    feedback.value = { type: 'warning', text: 'Erro inesperado ao gerar a jornada. Tente novamente.' };
  } finally {
    autoGenerating.value = false;
  }
};

/** Chama uma ação de escopo e mostra o resultado na página. */
const runScopeAction = async (path: string, flag: typeof linking) => {
  if (!props.projectId) return;
  flag.value = true;
  feedback.value = null;
  try {
    const { post } = useApi(`/projects/${props.projectId}/requirements/${path}`);
    const { data, error } = await post({});
    if (error) {
      feedback.value = {
        type: 'warning',
        text: 'Não foi possível falar com o servidor. Tente novamente.',
      };
      return;
    }
    const result = (data ?? {}) as { success?: boolean; message?: string };
    feedback.value = {
      type: result.success ? 'success' : 'warning',
      text: result.message || (result.success ? 'Pronto.' : 'A IA não conseguiu concluir.'),
    };
    await loadMatrix();
  } catch (err) {
    console.error(`Erro em ${path}:`, err);
    feedback.value = { type: 'warning', text: 'Erro inesperado. Tente novamente.' };
  } finally {
    flag.value = false;
  }
};

const linkToWbs = () => runScopeAction('link-wbs', linking);

const createMissingPackages = async () => {
  const ok = await askConfirm({
    title: 'Criar pacotes na WBS?',
    message:
      `Serão criados pacotes para ${unscopedCount.value} item(ns) fora do escopo. ` +
      'Depois, replaneje as ondas para incluí-los no cronograma.',
    confirmText: 'Criar pacotes',
  });
  if (ok) await runScopeAction('create-missing-packages', creatingPackages);
};

const openPackagesDialog = (req: Requirement) => {
  editingRequirement.value = req;
  selectedPackageIds.value = [...(req.scope?.ownPackageIds || [])];
  packageSearch.value = '';
  packagesDialog.value = true;
};

const savePackages = async () => {
  if (!props.projectId || !editingRequirement.value) return;
  savingPackages.value = true;
  try {
    const { patch } = useApi(
      `/projects/${props.projectId}/requirements/${editingRequirement.value.id}/packages`,
    );
    const { error } = await patch({ wbsNodeIds: selectedPackageIds.value });
    if (error) {
      feedback.value = { type: 'warning', text: 'Não foi possível salvar o vínculo. Tente novamente.' };
      return;
    }
    packagesDialog.value = false;
    await loadMatrix();
  } finally {
    savingPackages.value = false;
  }
};

const deleteRequirement = async (requirementId: string) => {
  if (!requirementId) return;

  const ok = await askConfirm({
    title: 'Excluir item da jornada?',
    message: 'Essa ação não pode ser desfeita.',
    confirmText: 'Excluir',
    danger: true,
  });
  if (!ok) return;

  deletingRequirementId.value = requirementId;
  try {
    const { remove } = useApi(`/projects/requirements/${requirementId}`);
    const { error } = await remove();

    if (error) {
      console.error('Erro ao excluir item da jornada:', error);
      return;
    }

    await loadMatrix();
  } catch (err) {
    console.error('Erro excluindo item da jornada:', err);
  } finally {
    deletingRequirementId.value = null;
  }
};

const deleteAllRequirements = async () => {
  if (!props.projectId) return;

  const ok = await askConfirm({
    title: 'Excluir a jornada inteira?',
    message: `Os ${matrixData.value?.requirements.length || 0} item(ns) serão excluídos. Essa ação não pode ser desfeita.`,
    confirmText: 'Excluir tudo',
    danger: true,
  });
  if (!ok) return;

  loading.value = true;
  try {
    const { remove } = useApi(`/projects/${props.projectId}/requirements`);
    const { error } = await remove();

    if (error) {
      console.error('Erro ao excluir todos os itens da jornada:', error);
      return;
    }

    await loadMatrix();
  } catch (err) {
    console.error('Erro excluindo todos os itens da jornada:', err);
  } finally {
    loading.value = false;
  }
};

const getRequirementLevelLabel = (requirement: Requirement): string => {
  const value = String(requirement.kind || requirement.type || '').toLowerCase();
  if (value === 'objective' || value === 'objetivo') return 'Objetivo';
  if (value === 'habit' || value === 'habito' || value === 'hábito') return 'Hábito';
  if (value === 'stage' || value === 'etapa') return 'Etapa';
  if (value === 'action' || value === 'acao' || value === 'ação') return 'Ação';
  if (value === 'functional') return 'Funcional';
  if (value === 'non_functional') return 'Não-Funcional';
  if (value === 'constraint') return 'Restrição';
  return 'Item';
};

const getTypeColor = (type: string): string => {
  switch (String(type || '').toLowerCase()) {
    case 'objective':
      return 'deep-purple';
    case 'habit':
      return 'primary';
    case 'stage':
      return 'info';
    case 'action':
      return 'success';
    default:
      return 'grey';
  }
};

onMounted(() => {
  loadMatrix();
});
</script>

<style scoped>
.rtm-container {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.table-container {
  margin-left: -6px;
  margin-right: -6px;
  width: calc(100% + 12px);
}

.rotate-180 {
  transform: rotate(180deg);
  transition: transform 0.2s ease-in-out;
}

.rtm-table {
  text-align: left;
  border: 1px solid #e0e0e0;
  border-radius: 4px;
  overflow: hidden;
  width: 100%;
}

.unmapped-row {
  background-color: rgba(244, 67, 54, 0.05);
}

.rtm-table tr {
  border-bottom: 1px solid #f5f5f5;
}

.rtm-table td {
  vertical-align: middle;
  height: auto;
  min-height: 40px;
  padding: 0.35rem 0.5rem !important;
}

.rtm-table .compact-cell {
  padding: 0.15rem 0.15rem !important;
}

.rtm-table tbody .compact-cell {
  padding: 0.15rem 0.15rem !important;
}

.rtm-table thead {
  background-color: #f5f5f5;
  font-weight: 600;
}

.rtm-table thead th {
  padding: 0.3rem 0.5rem !important;
  font-size: 0.95rem;
  height: 40px !important;
  line-height: 1 !important;
}

.tasks-list {
  max-height: 400px;
  overflow-y: auto;
  border: 1px solid #e0e0e0;
  border-radius: 4px;
}

.task-item {
  border-bottom: 1px solid #f5f5f5;
  background-color: #fafafa;
}

.task-item:last-child {
  border-bottom: none;
}

.task-item:hover {
  background-color: #f0f0f0;
}

.truncate-text {
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: default;
  width: 100%;
  max-width: 100%;
  min-width: 0;
}

.min-width-0 {
  min-width: 0;
}

.compact-chip {
  height: 24px !important;
  font-size: 0.78rem !important;
  padding: 0 8px !important;
}

.compact-btn {
  height: 28px !important;
  font-size: 0.78rem !important;
  padding: 0 10px !important;
}

.requirement-cell {
  /* o livro justifica o texto das páginas; aqui abriria buracos entre as palavras */
  text-align: left !important;
  padding: 0.4rem 0.6rem !important;
  max-width: 1px;
}

.requirement-wrapper {
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
  width: 100%;
  min-width: 0;
  line-height: 1.4;
}

.requirement-cell .truncate-text {
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
  width: 100%;
  line-height: 1.4;
  white-space: normal;
  word-wrap: break-word;
  font-size: 0.92rem !important;
}

.actions-row {
  padding: 0.5rem 0 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
  justify-content: flex-end;
}

/* Botões de ação sempre com o rótulo visível (antes só o ícone, expandindo ao passar o mouse) */
.expand-btn {
  font-size: 0.85rem !important;
  letter-spacing: 0.01em;
  text-transform: none;
}

.expand-btn .btn-text {
  white-space: nowrap;
}

:deep(.v-pagination) {
  gap: 0.15rem;
}

:deep(.v-pagination .v-btn) {
  min-width: 34px !important;
  height: 34px !important;
  font-size: 0.85rem !important;
}

.pagination-container {
  width: 100%;
  max-width: 100%;
  justify-content: center;
  margin-top: 0.1rem;
}

/* ---------- resumo e colunas de escopo ---------- */
.summary-text {
  cursor: pointer;
  padding: 0.65rem !important;
}

.summary-chip {
  padding: 0.05rem 0.5rem;
  border-radius: 999px;
  font-size: 0.78rem;
  background: rgba(255, 255, 255, 0.7);
  color: #334155;
}

.summary-chip.is-unscoped {
  color: #b91c1c;
}

.summary-chip.is-due,
.summary-chip.is-unplanned {
  color: #b45309;
}

.summary-chip.is-done {
  color: #15803d;
}

.summary-details {
  margin-top: 0.5rem;
  font-size: 0.85rem;
  color: #334155;
}

.packages-cell {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  width: 100%;
  padding: 0.15rem 0.25rem;
  border: 1px dashed transparent;
  border-radius: 4px;
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.packages-cell:hover,
.packages-cell:focus-visible {
  border-color: rgba(59, 130, 246, 0.45);
}

.packages-names {
  display: -webkit-box;
  flex: 1;
  overflow: hidden;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  font-size: 0.82rem;
  color: #334155;
}

.packages-empty {
  flex: 1;
  font-size: 0.82rem;
  font-style: italic;
  color: #b91c1c;
}

.packages-edit {
  flex: none;
  opacity: 0.5;
}

.package-options {
  max-height: 360px;
  overflow-y: auto;
}

.package-option {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}

.package-option small {
  color: #64748b;
}
</style>
