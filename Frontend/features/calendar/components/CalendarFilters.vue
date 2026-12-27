<template>
  <!-- Filtros do calendário (separados dos do mural) -->
  <div class="cf-root" :class="{ 'is-inline': inline }">
    <button
      type="button"
      class="cf-toggle"
      :class="{ 'has-active': activeCount > 0 }"
      :aria-expanded="open"
      @click="open = !open"
    >
      <svg class="cf-icon" viewBox="0 0 20 20" aria-hidden="true">
        <path
          d="M3 4.2h14l-5.3 6.2v4.9l-3.4-1.7v-3.2L3 4.2Z"
          fill="#edd29a"
          stroke="#fff3d6"
          stroke-width="1.3"
          stroke-linejoin="round"
        />
      </svg>
      <span>Filtros</span><span v-if="activeCount" class="cf-dot">{{ activeCount }}</span>
    </button>

    <div v-if="inline && open" class="cf-scrim" @click="open = false" />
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

/** `inline`: na linha do título da agenda do celular (a versão da sala é presa ao canto do quadro) */
defineProps<{ inline?: boolean }>();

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
  /* mesma altura da barra de salas, do outro lado */
  top: 16px;
  right: 16px;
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
  font-size: clamp(12px, 0.85vw, 16px);
  cursor: pointer;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.55);
}

.cf-toggle.has-active {
  border-color: hsl(42, 80%, 58%);
}

.cf-icon {
  flex: none;
  width: 15px;
  height: 15px;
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
  --ink: #241002;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  width: min(260px, 70vw);
  padding: 0.9rem 1rem 1rem;
  border: 2px solid rgba(36, 16, 2, 0.5);
  border-radius: 7px 11px 8px 10px;
  background: linear-gradient(180deg, #f6e8c3, #e6cf9a);
  color: var(--ink);
  font-family: 'IM Fell English', Georgia, serif;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.6);
}

.cf-field {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1rem;
  color: #3f220a;
}

.cf-input {
  min-height: 40px;
  padding: 0.35rem 0.5rem;
  border: 2px solid rgba(36, 16, 2, 0.4);
  border-radius: 7px 11px 8px 10px;
  background: rgba(255, 247, 222, 0.62);
  font-family: 'IM Fell English', Georgia, serif;
  font-size: 1.1rem;
  color: var(--ink);
}

.cf-input:focus {
  border-color: #8e1408;
  outline: none;
}

.cf-clear {
  min-height: 40px;
  border: 0;
  background:
    linear-gradient(180deg, rgba(255, 225, 190, 0.18), transparent 45%),
    linear-gradient(180deg, #8f2a1b, #5a130b);
  clip-path: polygon(0 0, 100% 0, 95% 50%, 100% 100%, 0 100%, 5% 50%);
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.15rem;
  color: #f8e3b4;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
  cursor: pointer;
}

.cf-clear:disabled {
  opacity: 0.5;
  cursor: default;
}

/* no celular: o botão fica na linha do título e o painel abre logo abaixo da faixa */
.cf-root.is-inline {
  position: static;
}

.cf-root.is-inline .cf-toggle {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 38px;
  padding: 6px 12px;
  border: 1.5px solid #c99748;
  border-radius: 8px;
  background:
    linear-gradient(180deg, rgba(255, 226, 172, 0.16) 0%, transparent 36%),
    linear-gradient(180deg, #7e5229 0%, #442410 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 232, 180, 0.4),
    inset 0 0 0 2px rgba(24, 10, 3, 0.45),
    0 2.5px 0 #170902,
    0 5px 10px rgba(0, 0, 0, 0.48);
  color: #fae7be;
  font: 700 0.8rem/1 var(--font-guild-body);
  text-shadow: 0 1px 2px rgba(14, 5, 1, 0.88);
}

.cf-root.is-inline .cf-toggle:active {
  transform: translateY(1.5px);
}

.cf-root.is-inline .cf-toggle.has-active {
  border-color: #ffe29a;
  box-shadow:
    inset 0 1px 0 rgba(255, 240, 200, 0.46),
    inset 0 0 0 2px rgba(24, 10, 3, 0.42),
    0 0 12px rgba(240, 198, 108, 0.4);
}

.cf-root.is-inline .cf-panel {
  position: absolute;
  top: calc(100% + 6px);
  right: 12px;
  left: 12px;
  width: auto;
  max-height: calc(100dvh - var(--head-h) - var(--phone-bar) - 14px);
  box-sizing: border-box;
  overflow-y: auto;
  border: 1.5px solid #9e733e;
  border-radius: 8px;
  background:
    radial-gradient(ellipse at 20% 8%, rgba(255, 250, 234, 0.72), transparent 56%),
    linear-gradient(180deg, #f6ead0 0%, #e4cfa3 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 252, 242, 0.86),
    inset 0 0 0 2px rgba(166, 124, 68, 0.18),
    0 12px 28px rgba(0, 0, 0, 0.62);
  text-align: left;
  text-shadow: none;
}

.cf-scrim {
  position: fixed;
  inset: 0;
}

.cf-root.is-inline .cf-panel,
.cf-root.is-inline .cf-field,
.cf-root.is-inline .cf-input,
.cf-root.is-inline .cf-clear {
  font-family: var(--font-guild-body);
}

.cf-root.is-inline .cf-field {
  font-size: 0.86rem;
  font-weight: 700;
  color: #4b2b10;
}

.cf-root.is-inline .cf-input {
  border: 1.5px solid #9c723e;
  border-radius: 6px;
  background: rgba(255, 250, 236, 0.86);
  box-shadow: inset 0 1px 3px rgba(58, 30, 8, 0.16);
  font-size: 0.96rem;
}

.cf-root.is-inline .cf-clear {
  min-height: 44px;
  border: 1.5px solid #cfa052;
  border-radius: 7px;
  background:
    linear-gradient(180deg, rgba(255, 224, 172, 0.18) 0%, transparent 40%),
    linear-gradient(180deg, #9f2d1e 0%, #64140a 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 236, 196, 0.4),
    0 2px 0 #2e0a04;
  clip-path: none;
  font-size: 0.92rem;
  font-weight: 700;
}
</style>
