<!-- Abas das colunas do Kanban no Mural mobile (a dica de deslizar fica em PhoneSwipeTip). -->
<template>
  <div class="kanban-tabs-shell">
    <div class="hanging-tabs" role="tablist" aria-label="Situação das missões">
      <button
        v-for="tab in tabs"
        :key="tab.status"
        type="button"
        role="tab"
        class="hanging-plaque"
        :class="[
          `is-${tab.status}`,
          { 'is-active': activeColumn === tab.status, 'is-drop-target': highlightColumn === tab.status },
        ]"
        :aria-selected="activeColumn === tab.status"
        @click="emit('select', tab.status)"
      >
        <span class="plaque-label">{{ tab.label }}</span
        >{{ ' ' }}<span class="plaque-count">{{ tab.count }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { KanbanColumnStatus } from '~/features/tasks/composables/kanbanRules';

const props = defineProps<{
  activeColumn: KanbanColumnStatus;
  todoCount: number;
  doingLabel: string;
  doingCount: number;
  doneCount: number;
  highlightColumn?: KanbanColumnStatus | null;
}>();

const emit = defineEmits<{ select: [status: KanbanColumnStatus] }>();

const tabs = computed<Array<{ status: KanbanColumnStatus; label: string; count: string | number }>>(
  () => [
    { status: 'todo', label: 'Contratos', count: props.todoCount },
    { status: 'doing', label: 'Em combate', count: props.doingLabel },
    { status: 'done', label: 'Vitórias', count: props.doneCount },
  ],
);
</script>

<style scoped>
.kanban-tabs-shell {
  margin: 10px 0;
}

.hanging-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 3px;
  padding: 3px;
  border: 1px solid rgba(201, 156, 82, 0.55);
  border-radius: 8px;
  background: rgba(16, 8, 3, 0.6);
}

.hanging-plaque {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-height: 44px;
  padding: 4px;
  border: 0;
  border-radius: 6px;
  color: #d9c194;
  font: 600 0.8rem/1.15 var(--font-guild-body);
}

.hanging-plaque.is-active {
  background: linear-gradient(180deg, #efe0bd 0%, #dcc493 100%);
  color: #2b1608;
  font-weight: 700;
}

.hanging-plaque.is-drop-target {
  box-shadow:
    inset 0 0 0 2px #fff0b8,
    0 0 14px rgba(255, 208, 96, 0.8);
}

.hanging-plaque:focus-visible {
  outline: 2px solid #ffd98a;
  outline-offset: 2px;
}

.plaque-count {
  font-size: 0.72rem;
  font-variant-numeric: tabular-nums;
  opacity: 0.75;
}
</style>
