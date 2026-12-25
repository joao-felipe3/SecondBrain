<template>
  <div class="forge-actions">
    <v-btn
      variant="flat"
      class="guild-btn guild-btn--ink"
      prepend-icon="mdi-close"
      :disabled="processing"
      @click="emit('cancel')"
    >
      Cancelar tudo
    </v-btn>

    <div class="forge-actions-main">
      <template v-if="!currentGeneratedResult && canForge && !processing">
        <v-btn
          v-if="failed"
          variant="flat"
          class="guild-btn guild-btn--gold"
          prepend-icon="mdi-refresh"
          @click="emit('retry')"
        >
          Tentar de novo
        </v-btn>
        <v-btn
          variant="flat"
          class="guild-btn"
          :class="failed ? 'guild-btn--wood' : 'guild-btn--gold'"
          prepend-icon="mdi-lightning-bolt"
          @click="emit('open-model-selection')"
        >
          {{ failed ? 'Trocar modelo' : 'Escolher modelo e forjar' }}
        </v-btn>
      </template>

      <v-btn
        v-if="currentGeneratedResult"
        variant="flat"
        class="guild-btn guild-btn--wood"
        prepend-icon="mdi-refresh"
        :disabled="processing"
        @click="emit('regenerate')"
      >
        Forjar de novo
      </v-btn>

      <v-btn
        v-if="currentGeneratedResult"
        variant="flat"
        class="guild-btn guild-btn--wood"
        prepend-icon="mdi-lightning-bolt"
        :disabled="processing"
        @click="emit('open-model-selection')"
      >
        Trocar modelo
      </v-btn>

      <v-btn
        v-if="currentGeneratedResult && Math.abs(differencePercentage) > 20"
        variant="flat"
        class="guild-btn guild-btn--wood"
        prepend-icon="mdi-scale-balance"
        :disabled="processing"
        @click="emit('open-resolution')"
      >
        Resolver discrepância
      </v-btn>

      <v-btn
        v-if="currentGeneratedResult && !isLastLeaf"
        variant="flat"
        class="guild-btn guild-btn--gold"
        prepend-icon="mdi-check"
        :loading="processing"
        @click="emit('approve-and-continue')"
      >
        Aprovar e continuar
      </v-btn>

      <v-btn
        v-if="isLastLeaf && currentGeneratedResult"
        variant="flat"
        class="guild-btn guild-btn--gold"
        prepend-icon="mdi-content-save"
        :loading="processing"
        @click="emit('save-all')"
      >
        Salvar todas ({{ approvedTasksCount }} {{ approvedTasksCount === 1 ? 'missão' : 'missões' }})
      </v-btn>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { PropType } from 'vue';
import type { GeneratedTasks } from '~/features/projects/composables/useConversionHelpers';

defineProps({
  currentGeneratedResult: { type: Object as PropType<GeneratedTasks | null>, default: null },
  isLastLeaf: { type: Boolean, required: true },
  processing: { type: Boolean, required: true },
  differencePercentage: { type: Number, required: true },
  approvedTasksCount: { type: Number, required: true },
  /** Há um pacote esperando ser forjado. */
  canForge: { type: Boolean, default: false },
  /** A última geração deste pacote falhou. */
  failed: { type: Boolean, default: false },
});

const emit = defineEmits<{
  cancel: [];
  regenerate: [];
  retry: [];
  'open-model-selection': [];
  'open-resolution': [];
  'approve-and-continue': [];
  'save-all': [];
}>();
</script>

<style scoped>
/* base de madeira da forja, onde ficam as ações */
.forge-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  padding: 0.75rem 1rem;
  background: linear-gradient(180deg, hsl(36, 45%, 78%) 0%, hsl(32, 40%, 70%) 100%);
  border-top: 2px solid hsl(28, 35%, 40%);
  box-shadow: inset 0 1px 0 rgba(255, 245, 220, 0.5);
}

.forge-actions-main {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>
