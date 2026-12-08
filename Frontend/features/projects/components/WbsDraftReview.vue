<template>
  <div class="wbs-draft" data-testid="wbs-draft">
    <div class="d-flex align-center justify-space-between mb-2">
      <h3>🌳 WBS gerada: revise antes de salvar</h3>
    </div>

    <v-alert type="info" variant="tonal" density="compact" class="mb-2 draft-note">
      Este plano só entra no projeto quando você clicar em <strong>Salvar WBS</strong>. Regra 8/80: cada
      pacote deve ter entre 8h e 80h estimadas.
    </v-alert>

    <v-alert
      v-if="budget"
      :type="budget.overBudget || budget.underBudget ? 'warning' : 'success'"
      variant="tonal"
      density="compact"
      class="mb-2 draft-note"
      data-testid="wbs-draft-budget"
    >
      <div>
        <strong>Cobertura do esforço da meta:</strong>
        {{ budget.totalLeafHours.toFixed(1) }}h / {{ budget.budgetHours.toFixed(1) }}h ({{
          budget.utilizationPct.toFixed(1)
        }}%).
      </div>
      <div v-if="budget.underBudget" class="text-caption mt-1">
        Os pacotes cobrem menos de 90% do esforço necessário: faltam etapas da meta. Gere a WBS novamente
        ou acrescente pacotes.
      </div>
      <div v-if="budget.overBudget" class="text-caption mt-1">
        Excesso de {{ budget.deltaHours.toFixed(1) }}h. Escolha como resolver antes de salvar.
      </div>
      <div v-if="budget.overBudget" class="d-flex flex-wrap gap-2 mt-2">
        <v-btn
          color="warning"
          variant="flat"
          size="small"
          :loading="resolving"
          data-testid="wbs-draft-normalize"
          @click="emit('resolve-budget', 'normalize')"
        >
          Normalizar para o budget
        </v-btn>
        <v-btn
          color="error"
          variant="outlined"
          size="small"
          :disabled="resolving"
          data-testid="wbs-draft-reject"
          @click="emit('resolve-budget', 'reject')"
        >
          Rejeitar esta WBS
        </v-btn>
      </div>
    </v-alert>

    <v-alert
      v-if="validation"
      :type="validation.valid ? 'success' : 'warning'"
      variant="tonal"
      density="compact"
      class="mb-2 draft-note"
      data-testid="wbs-draft-validation"
    >
      <span v-if="validation.valid">✅ Todos os pacotes respeitam a regra 8/80.</span>
      <span v-else>⚠️ {{ validation.violations.length }} pacote(s) fora da regra 8/80.</span>
    </v-alert>

    <MaterialsUsedBadge :used="materials" />
    <div v-if="research" class="text-caption mb-2" data-testid="research-used">
      <strong>🌐 Baseado em:</strong> pesquisa na web sobre o melhor método ({{
        research.sources.length
      }}
      fonte(s))
    </div>

    <WbsReviewPanel :nodes="nodes" @update:nodes="emit('update:nodes', $event)" />

    <v-divider class="my-2" />
    <div class="d-flex justify-space-between text-caption text-medium-emphasis">
      <span>Total de pacotes folha: {{ leafCount }}</span>
      <span>Horas estimadas: {{ totalHours }}h</span>
    </div>

    <p v-if="message" class="draft-error" role="alert" data-testid="wbs-draft-error">{{ message }}</p>

    <div class="draft-actions mt-3">
      <v-btn variant="text" :disabled="saving" data-testid="wbs-draft-discard" @click="emit('discard')">
        Descartar
      </v-btn>
      <v-btn
        color="success"
        variant="flat"
        prepend-icon="mdi-content-save"
        :loading="saving"
        :disabled="saving || resolving || nodes.length === 0 || Boolean(budget?.overBudget)"
        data-testid="wbs-draft-save"
        @click="emit('save')"
      >
        Salvar WBS
      </v-btn>
    </div>
  </div>
</template>

<script setup lang="ts">
import MaterialsUsedBadge from '~/features/projects/components/MaterialsUsedBadge.vue';
import WbsReviewPanel from '~/features/projects/components/WbsReviewPanel.vue';
import type { ResearchUsed } from '~/features/projects/composables/usePlanResearch';
import type {
  WBSBudgetValidation,
  WBSNodeUI,
  WBSValidation,
} from '~/features/projects/composables/planningTree';
import type { MaterialsUsed } from '~/features/projects/composables/useProjectMaterials';

defineProps<{
  nodes: WBSNodeUI[];
  validation: WBSValidation | null;
  budget: WBSBudgetValidation | null;
  materials: MaterialsUsed | null;
  research: ResearchUsed | null;
  resolving: boolean;
  saving: boolean;
  message: string;
  leafCount: number;
  totalHours: number;
}>();

const emit = defineEmits<{
  'update:nodes': [nodes: WBSNodeUI[]];
  save: [];
  discard: [];
  'resolve-budget': [strategy: 'normalize' | 'reject'];
}>();
</script>

<style scoped>
.wbs-draft {
  display: flex;
  flex-direction: column;
}
.draft-note {
  font-size: 0.78rem;
}
.draft-error {
  margin: 0.5rem 0 0;
  color: #9a2a1a;
  font-size: 0.8rem;
}
.draft-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>
