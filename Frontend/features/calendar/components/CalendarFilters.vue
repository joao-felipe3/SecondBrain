<template>
  <!-- Filtros do calendário (separados dos do mural) -->
  <div class="cf-root">
    <button
      type="button"
      class="cf-toggle"
      :class="{ 'has-active': activeCount > 0 }"
      :aria-expanded="open"
      @click="open = !open"
    >
      🔍 Filtros<span v-if="activeCount" class="cf-dot">{{ activeCount }}</span>
    </button>

    <div v-if="open" class="cf-panel" role="dialog" aria-label="Filtros do calendário">
      <label class="cf-field">
        <span>Projeto</span>
        <select v-model="state.projectFilter" class="cf-input" aria-label="Projeto">
          <option value="">Todos</option>
          <option v-for="project in projects" :key="project._id" :value="project._id">
            {{ project.name }}
          </option>
        </select>
      </label>
      <label class="cf-field">
        <span>Status</span>
        <select v-model="state.statusFilter" class="cf-input" aria-label="Status">
          <option v-for="item in STATUS_ITEMS" :key="item.value" :value="item.value">
            {{ item.title }}
          </option>
        </select>
      </label>
      <label class="cf-field">
        <span>Prioridade</span>
        <select v-model="state.priorityFilter" class="cf-input" aria-label="Prioridade">
          <option v-for="item in PRIORITY_ITEMS" :key="item.value" :value="item.value">
            {{ item.title }}
          </option>
        </select>
      </label>
      <label class="cf-field">
        <span>Dificuldade</span>
        <select v-model="state.difficultyFilter" class="cf-input" aria-label="Dificuldade">
          <option v-for="item in DIFFICULTY_ITEMS" :key="item.value" :value="item.value">
            {{ item.title }}
          </option>
        </select>
      </label>
      <button type="button" class="cf-clear" :disabled="!activeCount" @click="reset">Limpar</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useProjectStore } from '~/stores/project';
import { useCalendarFilters } from '~/features/calendar/composables/useCalendarFilters';

const STATUS_ITEMS = [
  { title: 'Todos', value: '' },
  { title: 'A fazer', value: 'todo' },
  { title: 'Em andamento', value: 'doing' },
  { title: 'Em revisão', value: 'review' },
  { title: 'Concluída', value: 'done' },
];
const PRIORITY_ITEMS = [
  { title: 'Todas', value: '' },
  { title: 'Alta', value: 'high' },
  { title: 'Média', value: 'medium' },
  { title: 'Baixa', value: 'low' },
];
const DIFFICULTY_ITEMS = [
  { title: 'Todas', value: '' },
  { title: 'Fácil', value: 'easy' },
  { title: 'Média', value: 'medium' },
  { title: 'Difícil', value: 'hard' },
];

const projectStore = useProjectStore();
const { state, activeCount, reset } = useCalendarFilters();
const open = ref(false);
const projects = computed(() => projectStore.projects as Array<{ _id: string; name: string }>);
</script>

<style scoped>
.cf-root {
  position: absolute;
  top: 1.6%;
  right: 1.4%;
  z-index: 8;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}

.cf-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.4em;
  padding: 0.45em 0.9em;
  border-radius: 8px;
  border: 1.5px solid hsl(30, 45%, 40%);
  background: linear-gradient(180deg, hsl(24, 35%, 26%), hsl(20, 40%, 16%));
  color: hsl(38, 65%, 86%);
  font-family: var(--font-guild-title, serif);
  font-size: clamp(11px, 0.85cqw, 16px);
  cursor: pointer;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.55);
}

.cf-toggle.has-active {
  border-color: hsl(42, 80%, 58%);
}

.cf-dot {
  display: inline-grid;
  place-items: center;
  min-width: 1.3em;
  height: 1.3em;
  padding: 0 0.25em;
  border-radius: 999px;
  background: hsl(42, 80%, 58%);
  color: #3d2814;
  font-size: 0.8em;
}

.cf-panel {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  width: min(220px, 60vw);
  padding: 0.7rem;
  border-radius: 10px;
  background: hsl(38, 45%, 92%);
  color: #3d2814;
  border: 2px solid hsl(30, 45%, 40%);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6);
}

.cf-field {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  font-size: 0.75rem;
  font-weight: 600;
}

.cf-input {
  padding: 0.3rem 0.4rem;
  border-radius: 6px;
  border: 1px solid hsl(30, 40%, 60%);
  background: hsl(38, 60%, 96%);
  font-size: 0.85rem;
}

.cf-clear {
  height: 30px;
  border-radius: 8px;
  border: 1px solid hsl(30, 45%, 40%);
  background: hsl(38, 50%, 85%);
  cursor: pointer;
}

.cf-clear:disabled {
  opacity: 0.5;
  cursor: default;
}
</style>
