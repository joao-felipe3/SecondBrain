<template>
  <!-- Perguntas de "tem certeza?" do app -->
  <!-- acima de tudo (a ficha do herói fica em 9999): uma confirmação nunca pode abrir escondida -->
  <v-dialog :model-value="!!question" max-width="460" :z-index="10100" @update:model-value="onToggle">
    <v-card v-if="question" class="confirm-card" role="alertdialog" :aria-label="question.title">
      <v-card-title class="confirm-title">{{ question.title }}</v-card-title>
      <v-card-text>
        <p class="confirm-message">{{ question.message }}</p>
      </v-card-text>
      <v-card-actions class="confirm-actions">
        <v-btn variant="flat" class="guild-btn guild-btn--ink confirm-no" @click="answer(false)">
          {{ question.cancelText || 'Cancelar' }}
        </v-btn>
        <v-btn
          variant="flat"
          class="guild-btn confirm-yes"
          :class="question.danger ? 'is-danger' : 'guild-btn--gold'"
          @click="answer(true)"
        >
          {{ question.confirmText || 'Confirmar' }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { useConfirmState } from '~/composables/ui/useConfirm';

const { question, answer } = useConfirmState();

/** Fechar fora da caixa ou com Esc é um "não" */
const onToggle = (open: boolean) => {
  if (!open) answer(false);
};
</script>

<style scoped>
.confirm-card {
  background: hsl(38, 45%, 92%);
  color: #3d2814;
}

.confirm-title {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.1rem;
  color: #5a3416;
  white-space: normal;
}

.confirm-message {
  margin: 0;
  font-size: 0.94rem;
  line-height: 1.45;
  white-space: pre-line;
}

.confirm-actions {
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
}

.confirm-yes.is-danger {
  border: 1px solid hsl(355, 60%, 28%);
  background: linear-gradient(180deg, hsl(355, 65%, 45%), hsl(355, 72%, 30%)) !important;
  color: hsl(38, 60%, 92%) !important;
}
</style>
