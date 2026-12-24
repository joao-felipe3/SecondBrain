<template>
  <v-dialog
    :model-value="modelValue"
    max-width="500"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card v-if="modelValue" class="delete-card">
      <v-card-title class="delete-title">Excluir projeto</v-card-title>

      <v-card-text>
        <p class="delete-text">
          Você está prestes a excluir o projeto <strong>{{ projectName }}</strong
          >. O projeto não pode ser recuperado.
        </p>
        <fieldset class="delete-options">
          <legend>{{ question }}</legend>
          <label>
            <input v-model="deleteOption" type="radio" value="unlink-tasks" />
            <span>Manter as tarefas, sem projeto</span>
          </label>
          <label>
            <input v-model="deleteOption" type="radio" value="delete-tasks" />
            <span>Excluir também as tarefas (ficam 30 dias na lixeira)</span>
          </label>
        </fieldset>
      </v-card-text>

      <v-card-actions class="delete-actions">
        <v-btn variant="flat" class="guild-btn guild-btn--ink delete-cancel" @click="close">
          Cancelar
        </v-btn>
        <v-btn variant="flat" class="guild-btn delete-confirm" @click="confirm"> Excluir projeto </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';

const props = defineProps<{
  modelValue: boolean;
  projectName: string;
  taskCount: number;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  confirm: [deleteTasks: boolean];
}>();

const deleteOption = ref<'delete-tasks' | 'unlink-tasks'>('unlink-tasks');

// a lista de projetos não informa quantas tarefas há: sem número, a pergunta não cita um "0"
const question = computed(() =>
  props.taskCount > 0
    ? `O que fazer com as ${props.taskCount} tarefa(s) do projeto?`
    : 'O que fazer com as tarefas do projeto?',
);

// cada abertura começa na opção que não apaga tarefas
watch(
  () => props.modelValue,
  (open) => {
    if (open) deleteOption.value = 'unlink-tasks';
  },
);

const close = () => emit('update:modelValue', false);

const confirm = () => {
  emit('confirm', deleteOption.value === 'delete-tasks');
  close();
};
</script>

<style scoped>
.delete-card {
  background: hsl(38, 45%, 92%);
  color: #3d2814;
}

.delete-title {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.1rem;
  color: #5a3416;
}

.delete-text {
  margin: 0 0 0.9rem;
  font-size: 0.94rem;
}

.delete-options {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  border: 0;
  font-size: 0.9rem;
}

.delete-options legend {
  margin-bottom: 0.4rem;
  font-weight: 600;
}

.delete-options label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
}

.delete-options input {
  accent-color: var(--guild-wax-red, #a61b2b);
}

.delete-actions {
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
}

.delete-confirm {
  border: 1px solid hsl(355, 60%, 28%);
  background: linear-gradient(180deg, hsl(355, 65%, 45%), hsl(355, 72%, 30%)) !important;
  color: hsl(38, 60%, 92%) !important;
}
</style>
