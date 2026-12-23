<template>
  <v-dialog
    :model-value="modelValue"
    max-width="500"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card class="model-card">
      <v-card-title class="d-flex align-center justify-space-between">
        <span>Escolher o modelo da IA</span>
        <v-btn
          icon="mdi-close"
          size="small"
          variant="text"
          aria-label="Fechar"
          @click="emit('update:modelValue', false)"
        />
      </v-card-title>

      <v-divider />

      <v-card-text>
        <p class="text-body-2 mb-4">
          {{ replaces ? 'As missões deste pacote serão geradas de novo. ' : '' }}O modelo vale para este
          pacote e para os próximos, até você trocar.
        </p>

        <v-radio-group v-model="selectedModel" density="compact" hide-details>
          <template v-for="model in FORGE_MODELS" :key="model.value">
            <v-radio :value="model.value" :label="model.label" />
            <div class="model-hint ml-7 mb-3">{{ model.hint }}</div>
          </template>
        </v-radio-group>
      </v-card-text>

      <v-divider />

      <v-card-actions class="justify-end pa-4">
        <v-btn variant="flat" class="guild-btn guild-btn--ink" @click="emit('update:modelValue', false)">
          Cancelar
        </v-btn>
        <v-btn variant="flat" class="guild-btn guild-btn--gold" @click="emit('choose', selectedModel)">
          {{ replaces ? 'Forjar de novo' : 'Forjar missões' }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { FORGE_MODELS } from '~/features/projects/composables/forgeModels';

const props = defineProps({
  modelValue: { type: Boolean, required: true },
  /** O modelo em uso ('' é o padrão do servidor). */
  current: { type: String, default: '' },
  /** Já há missões em revisão, que serão substituídas. */
  replaces: { type: Boolean, default: false },
});

const emit = defineEmits<{
  'update:modelValue': [val: boolean];
  choose: [model: string];
}>();

const selectedModel = ref(props.current);
// cancelar não guarda a marcação: ao reabrir, volta ao modelo em uso
watch(
  () => props.modelValue,
  (open) => {
    if (open) selectedModel.value = props.current;
  },
);
</script>

<style scoped>
/* o mesmo pergaminho da forja, que fica atrás */
.v-card.model-card {
  border: 3px solid var(--guild-wood-mid);
  border-radius: 10px !important;
  background: radial-gradient(
    ellipse at 50% 30%,
    hsl(40, 70%, 92%) 0%,
    hsl(36, 50%, 82%) 100%
  ) !important;
  color: var(--guild-parchment-ink);
}

.model-hint {
  font-size: 0.8rem;
  line-height: 1.35;
  color: hsl(25, 35%, 28%);
}
</style>
