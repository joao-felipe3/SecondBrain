<template>
  <div class="wbs-draft" data-testid="wbs-draft">
    <div class="draft-head">
      <h3 class="draft-title">🌳 Revise a WBS</h3>
      <v-chip size="x-small" variant="tonal" color="primary">{{ leafCount }} pacotes</v-chip>
      <v-chip size="x-small" variant="tonal" color="info">{{ totalHours }}h</v-chip>
      <span
        v-if="validation"
        :class="['draft-chip', validation.valid ? 'is-ok' : 'is-warn']"
        data-testid="wbs-draft-validation"
      >
        <template v-if="validation.valid">✅ Todos os pacotes respeitam a regra 8/80</template>
        <template v-else>⚠️ {{ validation.violations.length }} pacote(s) fora da regra 8/80</template>
      </span>
    </div>

    <div
      v-if="budget"
      :class="['draft-budget', budget.overBudget || budget.underBudget ? 'is-warn' : 'is-ok']"
      data-testid="wbs-draft-budget"
    >
      <span>
        <strong>Cobertura do esforço da meta:</strong>
        {{ budget.totalLeafHours.toFixed(1) }}h / {{ budget.budgetHours.toFixed(1) }}h ({{
          budget.utilizationPct.toFixed(1)
        }}%)
      </span>
      <span v-if="budget.underBudget" class="draft-budget-note">
        Faltam etapas da meta: acrescente pacotes ou gere de novo.
      </span>
      <span v-if="budget.overBudget" class="draft-budget-note">
        Excesso de {{ budget.deltaHours.toFixed(1) }}h: resolva antes de salvar.
      </span>
      <span v-if="budget.overBudget" class="draft-budget-actions">
        <v-btn
          color="warning"
          variant="flat"
          size="x-small"
          :loading="resolving"
          data-testid="wbs-draft-normalize"
          @click="emit('resolve-budget', 'normalize')"
        >
          Normalizar para o budget
        </v-btn>
        <v-btn
          color="error"
          variant="outlined"
          size="x-small"
          :disabled="resolving"
          data-testid="wbs-draft-reject"
          @click="emit('resolve-budget', 'reject')"
        >
          Rejeitar esta WBS
        </v-btn>
      </span>
    </div>

    <MaterialsUsedBadge :used="materials" class="draft-origin" />
    <div v-if="research" class="draft-origin" data-testid="research-used">
      <strong>🌐 Baseado em:</strong> pesquisa na web sobre o melhor método ({{
        research.sources.length
      }}
      fonte(s))
    </div>

    <WbsReviewPanel :nodes="nodes" @update:nodes="emit('update:nodes', $event)" />

    <p v-if="message" class="draft-error" role="alert" data-testid="wbs-draft-error">{{ message }}</p>

    <div class="draft-actions">
      <span class="draft-note">Só entra no projeto ao clicar em Salvar WBS.</span>
      <v-spacer />
      <v-btn
        variant="text"
        size="small"
        :disabled="saving"
        data-testid="wbs-draft-discard"
        @click="emit('discard')"
      >
        Descartar
      </v-btn>
      <v-btn
        color="success"
        variant="flat"
        size="small"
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
/* Cabeçalho e rodapé fixos; só a lista rola, então os botões nunca somem da tela */
.wbs-draft {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  height: 100%;
  min-height: 0;
}
.draft-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem;
}
.draft-title {
  margin: 0 0.3rem 0 0;
  font-size: 1rem;
}
.draft-chip,
.draft-budget {
  padding: 0.15rem 0.5rem;
  border-radius: 6px;
  font-size: 0.75rem;
  line-height: 1.3;
}
.draft-budget {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem 0.6rem;
}
.is-ok {
  background: #e7f6ec;
  color: #166534;
}
.is-warn {
  background: #fff4dc;
  color: #8a5a00;
}
.draft-budget-actions {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.3rem;
}
.draft-origin {
  font-size: 0.75rem;
  line-height: 1.3;
}
.draft-origin:deep(.materials-badge) {
  margin-bottom: 0;
  padding: 0.2rem 0.5rem;
}
.draft-error {
  margin: 0;
  color: #9a2a1a;
  font-size: 0.8rem;
}
.draft-actions {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding-top: 0.2rem;
}
.draft-note {
  font-size: 0.72rem;
  color: #64748b;
}
</style>
