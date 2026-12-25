<template>
  <!-- `wood`: painel de madeira da Sidebar antiga; `plain`: só os campos, para a prancha/gaveta do mural -->
  <component :is="variant === 'plain' ? 'div' : WoodPanel" v-bind="wrapperAttrs">
    <div class="filters-container" :class="{ 'is-plain': variant === 'plain' }">
      <div class="filter-group search-group">
        <label class="filter-label" for="mural-filter-search">Buscar</label>
        <div class="search-input-wrap">
          <span class="search-ico" aria-hidden="true">🔎</span>
          <input
            id="mural-filter-search"
            v-model="extra.searchQuery"
            type="text"
            class="search-input"
            placeholder="Título ou descrição..."
            aria-label="Buscar tarefa por título ou descrição"
          />
          <button
            v-if="extra.searchQuery"
            type="button"
            class="search-clear"
            aria-label="Limpar busca"
            @click="extra.searchQuery = ''"
          >
            ✕
          </button>
        </div>
      </div>

      <div class="filter-group views-group">
        <label class="filter-label">Visões</label>
        <div class="views-inline-row">
          <v-select
            v-model="selectedViewId"
            :items="viewItems"
            item-title="title"
            item-value="value"
            density="comfortable"
            variant="outlined"
            hide-details
            color="primary"
            class="filter-select"
            @update:model-value="applySelectedView"
          />
          <input
            v-model="viewName"
            class="view-name"
            type="text"
            :maxlength="MAX_VIEW_NAME"
            placeholder="Nome da visão"
            aria-label="Nome da visão"
            @keydown.enter.prevent="saveView"
          />
          <button type="button" class="view-btn" @click="saveView">Salvar</button>
        </div>
        <div v-if="selectedUserView" class="view-row">
          <button type="button" class="view-btn" @click="renameView">Renomear</button>
          <button type="button" class="view-btn is-danger" @click="removeView">Apagar</button>
        </div>
        <p v-if="viewMessage" class="view-message" role="status">{{ viewMessage }}</p>
      </div>

      <h3 v-if="variant === 'plain'" class="filter-section">Filtrar</h3>
      <div class="filter-grid">
        <div class="filter-group">
          <label class="filter-label">Projeto</label>
          <v-select
            v-model="localProjectFilter"
            :items="projectItems"
            item-title="title"
            item-value="value"
            density="comfortable"
            variant="outlined"
            hide-details
            color="primary"
            class="filter-select"
            @update:model-value="emitChanges"
          />
        </div>

        <div v-if="areas.length" class="filter-group">
          <label class="filter-label">Área da vida</label>
          <v-select
            v-model="extra.areaFilter"
            :items="areaItems"
            item-title="title"
            item-value="value"
            density="comfortable"
            variant="outlined"
            hide-details
            color="primary"
            class="filter-select"
          />
        </div>

        <div class="filter-group">
          <label class="filter-label">Tipo</label>
          <v-select
            v-model="localTypeFilter"
            :items="typeItems"
            item-title="title"
            item-value="value"
            density="comfortable"
            variant="outlined"
            hide-details
            color="primary"
            class="filter-select"
            @update:model-value="emitChanges"
          />
        </div>

        <div class="filter-group">
          <label class="filter-label">Prioridade</label>
          <v-select
            v-model="localPriorityFilter"
            :items="priorityItems"
            item-title="title"
            item-value="value"
            density="comfortable"
            variant="outlined"
            hide-details
            color="primary"
            class="filter-select"
            @update:model-value="emitChanges"
          />
        </div>

        <div class="filter-group">
          <label class="filter-label">Status</label>
          <v-select
            v-model="extra.statusFilter"
            :items="statusItems"
            item-title="title"
            item-value="value"
            density="comfortable"
            variant="outlined"
            hide-details
            color="primary"
            class="filter-select"
          />
        </div>

        <div class="filter-group">
          <label class="filter-label">Dificuldade</label>
          <v-select
            v-model="extra.difficultyFilter"
            :items="difficultyItems"
            item-title="title"
            item-value="value"
            density="comfortable"
            variant="outlined"
            hide-details
            color="primary"
            class="filter-select"
          />
        </div>

        <div class="filter-group">
          <label class="filter-label">Prazo</label>
          <v-select
            v-model="extra.dueFilter"
            :items="dueItems"
            item-title="title"
            item-value="value"
            density="comfortable"
            variant="outlined"
            hide-details
            color="primary"
            class="filter-select"
          />
        </div>
      </div>

      <h3 v-if="variant === 'plain'" class="filter-section">Ordem</h3>
      <div class="filter-group">
        <label class="filter-label">Ordenar por</label>
        <div class="sort-row">
          <v-select
            v-model="extra.sortKey"
            :items="sortItems"
            item-title="title"
            item-value="value"
            density="comfortable"
            variant="outlined"
            hide-details
            color="primary"
            class="filter-select"
          />
          <button
            type="button"
            class="sort-direction"
            :disabled="!extra.sortKey"
            :aria-label="extra.sortDirection === 'asc' ? 'Ordem crescente' : 'Ordem decrescente'"
            @click="extra.sortDirection = extra.sortDirection === 'asc' ? 'desc' : 'asc'"
          >
            {{ extra.sortDirection === 'asc' ? '↑' : '↓' }}
          </button>
        </div>
      </div>

      <div class="buttons-row">
        <button
          v-if="variant === 'plain'"
          type="button"
          class="clear-btn clear-ribbon"
          @click="clearFilters"
        >
          ✦ Limpar filtros ✦
        </button>
        <SvgButton
          v-else
          label="Limpar"
          @click="clearFilters"
          :width="200"
          :labelSize="22"
          class="clear-btn"
        />
      </div>

      <button type="button" class="archive-link" @click="openTaskArchive">
        <span aria-hidden="true">🗃️</span> Um dia e lixeira
      </button>
    </div>
  </component>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import WoodPanel from '~/components/ui/panels/WoodPanel.vue';
import SvgButton from '~/components/ui/svg/Button.vue';
import { useLifeAreas } from '~/composables/useLifeAreas';
import { useTaskFilterState } from '~/composables/utils/useTaskFilterState';
import {
  DIFFICULTY_OPTIONS,
  DUE_OPTIONS,
  PRIORITY_OPTIONS,
  STATUS_OPTIONS,
  TYPE_OPTIONS,
} from '~/composables/utils/taskFilterOptions';
import { openTaskArchive } from '~/composables/useTaskArchive';
import { useSavedViews } from '~/composables/useSavedViews';
import { MAX_VIEW_NAME, expandFilters, isFactoryView } from '~/composables/utils/savedViews';
import type { SortDirection, TaskSortKey } from '~/composables/utils/taskFilters';
import type { Project } from '~/models/Project';

interface Props {
  projects: Project[];
  projectFilter?: string;
  typeFilter?: string;
  priorityFilter?: string;
  variant?: 'wood' | 'plain';
}

interface Emits {
  (e: 'update:projectFilter', value: string): void;
  (e: 'update:typeFilter', value: string): void;
  (e: 'update:priorityFilter', value: string): void;
}

const props = withDefaults(defineProps<Props>(), {
  projectFilter: '',
  typeFilter: '',
  priorityFilter: '',
  variant: 'wood',
});

const wrapperAttrs = computed(() =>
  props.variant === 'plain'
    ? { class: 'filters-plain' }
    : {
        title: 'Filtros',
        titleOffset: '-11.5%',
        contentStyle: { top: '-17%', left: '0%' },
        class: 'filters-woodpanel',
        style: 'overflow: visible; margin-top: 1rem; height: 45vh; width: 64vh',
      },
);

const emit = defineEmits<Emits>();

// Filtros novos e ordenação: estado compartilhado (o quadro lê o mesmo valor)
const { state: extra, reset: resetExtra } = useTaskFilterState();
const statusItems = STATUS_OPTIONS;
const difficultyItems = DIFFICULTY_OPTIONS;
const dueItems = DUE_OPTIONS;
const sortItems = [
  { title: 'Sem ordem própria', value: '' },
  { title: 'Prazo', value: 'deadline' },
  { title: 'Prioridade', value: 'priority' },
  { title: 'Dificuldade', value: 'difficulty' },
  { title: 'Criação', value: 'created' },
];

const localProjectFilter = ref(props.projectFilter);
const localTypeFilter = ref(props.typeFilter);
const localPriorityFilter = ref(props.priorityFilter);

const projectItems = computed(() => [
  { title: 'Todos', value: '' },
  ...props.projects.map((proj) => ({ title: proj.name, value: proj._id })),
]);

const { areas, ensure: ensureAreas } = useLifeAreas();
const areaItems = computed(() => [
  { title: 'Todas', value: '' },
  ...areas.value.map(({ id, name }) => ({ title: name, value: id })),
]);

const typeItems = TYPE_OPTIONS;

const priorityItems = PRIORITY_OPTIONS;

// Watch for external updates to props
watch(
  () => props.projectFilter,
  (newVal) => {
    localProjectFilter.value = newVal;
  },
);
watch(
  () => props.typeFilter,
  (newVal) => {
    localTypeFilter.value = newVal;
  },
);
watch(
  () => props.priorityFilter,
  (newVal) => {
    localPriorityFilter.value = newVal;
  },
);

function emitChanges() {
  emit('update:projectFilter', localProjectFilter.value);
  emit('update:typeFilter', localTypeFilter.value);
  emit('update:priorityFilter', localPriorityFilter.value);
}

// Visões salvas: as de fábrica mais as do usuário (nas configurações)
const { userViews, allViews, ensureSettings, saveCurrent, rename, remove } = useSavedViews();
const selectedViewId = ref('');
const viewName = ref('');
const viewMessage = ref('');

const viewItems = computed(() => [
  { title: 'Nenhuma', value: '' },
  ...allViews.value.map((view) => ({
    title: isFactoryView(view.id) ? `★ ${view.name}` : view.name,
    value: view.id,
  })),
]);
const selectedUserView = computed(
  () => userViews.value.find((view) => view.id === selectedViewId.value) ?? null,
);

const currentFilters = () => ({
  projectFilter: localProjectFilter.value,
  typeFilter: localTypeFilter.value,
  priorityFilter: localPriorityFilter.value,
  statusFilter: extra.statusFilter,
  difficultyFilter: extra.difficultyFilter,
  dueFilter: extra.dueFilter,
  areaFilter: extra.areaFilter,
});
const currentSort = () => ({ key: extra.sortKey, direction: extra.sortDirection });

function applySelectedView() {
  viewMessage.value = '';
  const view = allViews.value.find((v) => v.id === selectedViewId.value);
  if (!view) return;
  const filters = expandFilters(view.filters);
  localProjectFilter.value = filters.projectFilter;
  localTypeFilter.value = filters.typeFilter;
  localPriorityFilter.value = filters.priorityFilter;
  extra.statusFilter = filters.statusFilter as typeof extra.statusFilter;
  extra.difficultyFilter = filters.difficultyFilter as typeof extra.difficultyFilter;
  extra.dueFilter = filters.dueFilter as typeof extra.dueFilter;
  extra.areaFilter = areas.value.some(({ id }) => id === filters.areaFilter) ? filters.areaFilter : '';
  extra.sortKey = view.sort.key as TaskSortKey;
  extra.sortDirection = view.sort.direction as SortDirection;
  viewName.value = isFactoryView(view.id) ? '' : view.name;
  emitChanges();
}

async function saveView() {
  const error = await saveCurrent(viewName.value, currentFilters(), currentSort());
  if (error) {
    viewMessage.value = error;
    return;
  }
  const saved = userViews.value.find((view) => view.name === viewName.value.trim());
  selectedViewId.value = saved?.id ?? '';
  viewMessage.value = 'Visão salva.';
}

async function renameView() {
  const error = await rename(selectedViewId.value, viewName.value);
  viewMessage.value = error ?? 'Visão renomeada.';
}

async function removeView() {
  const id = selectedViewId.value;
  const error = await remove(id);
  if (error) {
    viewMessage.value = error;
    return;
  }
  if (!userViews.value.some((view) => view.id === id)) {
    selectedViewId.value = '';
    viewName.value = '';
    viewMessage.value = 'Visão apagada.';
  }
}

onMounted(() => {
  void ensureSettings();
  void ensureAreas();
});

function clearFilters() {
  localProjectFilter.value = '';
  localTypeFilter.value = '';
  localPriorityFilter.value = '';
  resetExtra();
  emitChanges();
}
</script>

<style scoped>
.filters-container {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem 1.1rem 1.25rem;
  height: 100%;
  width: 60%;
  margin-left: 1rem;
  max-width: 100%;
  box-sizing: border-box;
  overflow-y: auto;
  overflow-x: hidden;
}

.filters-container.is-plain {
  width: 100%;
  margin-left: 0;
  padding: 0;
  gap: 0.7rem;
  overflow: visible;
}

.filters-container.is-plain .filter-label {
  color: var(--guild-wood-dark, #2b1810);
  font-size: 12px;
}

.filters-container.is-plain .buttons-row {
  justify-content: center;
}

.filters-woodpanel {
  display: flex;
  flex-direction: column;
  height: 55vh;
  width: 100%;
}

.filter-group {
  display: flex;
  flex-direction: column;
  gap: 0rem;
}

.filter-label {
  font-size: 13px;
  font-weight: 600;
  color: white;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  font-family: 'Irish Grover', cursive;
}

.filter-select {
  width: 100%;
}

.view-row {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.4rem;
}

.view-name {
  flex: 1;
  min-width: 0;
  height: 48px;
  padding: 0 0.7rem;
  border-radius: 10px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.22);
  background: rgba(var(--v-theme-surface), 0.95);
  font-size: 0.9rem;
}

.view-btn {
  flex: none;
  height: 48px;
  padding: 0 0.8rem;
  border-radius: 10px;
  border: 1px solid hsl(30, 45%, 40%);
  background: linear-gradient(180deg, hsl(24, 35%, 26%), hsl(20, 40%, 16%));
  color: hsl(38, 65%, 86%);
  font-size: 0.85rem;
  cursor: pointer;
}

.view-btn.is-danger {
  border-color: hsl(355, 60%, 40%);
}

.view-message {
  margin: 0.35rem 0 0;
  font-size: 0.8rem;
  color: hsl(38, 65%, 86%);
}

.sort-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.sort-direction {
  flex: none;
  width: 44px;
  height: 44px;
  border-radius: 10px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.22);
  background: rgba(var(--v-theme-surface), 0.95);
  font-size: 1.2rem;
  cursor: pointer;
}

.sort-direction:disabled {
  opacity: 0.45;
  cursor: default;
}

:deep(.filter-select .v-field) {
  border-radius: 10px;
  background: rgba(var(--v-theme-surface), 0.95);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
}

:deep(.filter-select .v-field__outline) {
  color: rgba(var(--v-theme-on-surface), 0.22);
}

:deep(.filter-select .v-field--focused .v-field__outline) {
  color: rgba(var(--v-theme-primary), 0.85);
}

:deep(.filter-select .v-select__selection-text),
:deep(.filter-select input) {
  font-family: 'Irish Grover', cursive;
  font-size: 13px;
}

.filter-actions {
  display: flex;
  gap: 0.5rem;
}

.buttons-row {
  display: flex;
  flex-direction: row;
  padding-top: 0.75rem;
  margin-left: 0.75rem;
  border-top: 1px solid rgba(var(--v-theme-on-surface), 0.1);
}

.status-text {
  font-size: 11px;
  color: rgba(var(--v-theme-on-surface), 0.7);
  text-align: center;
  font-weight: 500;
}

.clear-btn {
  font-family: 'Irish Grover', cursive;
  letter-spacing: 0.5px;
}

/* ---- gaveta lateral em madeira escura e latão envelhecido ---- */
.filters-container.is-plain {
  --ink: #fdf2d8;
  --ink-soft: #ebd3a7;
  --gold: #d9a441;
  --field-bg: rgba(20, 10, 4, 0.56);
  --field-border: rgba(184, 137, 58, 0.42);
  gap: 0.9rem;
  font-family: 'Irish Grover', cursive;
}

.search-input-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.search-ico {
  position: absolute;
  left: 0.7rem;
  font-size: 0.9rem;
  opacity: 0.8;
  pointer-events: none;
}

.search-input {
  width: 100%;
  box-sizing: border-box;
  min-height: 44px;
  padding: 0 2.1rem 0 2.2rem;
  border-radius: 10px;
  border: 1.5px solid rgba(184, 137, 58, 0.45);
  background: rgba(20, 10, 4, 0.58);
  color: #fdf2d8;
  font-family: 'Irish Grover', cursive;
  font-size: 0.92rem;
  outline: none;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.search-input::placeholder {
  color: rgba(235, 211, 167, 0.55);
  font-style: italic;
}

.search-input:focus {
  border-color: #fde68a;
  box-shadow: 0 0 0 2px rgba(217, 164, 65, 0.25);
}

.search-clear {
  position: absolute;
  right: 0.5rem;
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: 999px;
  background: rgba(184, 137, 58, 0.25);
  color: #fdf2d8;
  font-size: 0.75rem;
  cursor: pointer;
}

.search-clear:hover {
  background: rgba(184, 137, 58, 0.45);
}

.filter-section {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0.25rem 0 0;
  font-family: 'Irish Grover', cursive;
  font-size: 1.05rem;
  font-weight: 400;
  letter-spacing: 0.04em;
  color: #fde68a;
}

.filter-section::after {
  content: '';
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, rgba(217, 164, 65, 0.55), transparent);
}

.filter-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.65rem 0.75rem;
}

.filters-container.is-plain .filter-label {
  margin-bottom: 0.2rem;
  font-family: 'Irish Grover', cursive;
  font-size: 0.8rem;
  font-weight: 400;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--ink-soft);
}

.filters-container.is-plain :deep(.filter-select .v-field) {
  border-radius: 10px;
  background: var(--field-bg);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.35);
}

.filters-container.is-plain :deep(.filter-select .v-field__outline) {
  color: var(--field-border);
  --v-field-border-width: 1.5px;
}

.filters-container.is-plain :deep(.filter-select .v-field:hover .v-field__outline),
.filters-container.is-plain :deep(.filter-select .v-field--focused .v-field__outline) {
  color: #fde68a;
}

.filters-container.is-plain :deep(.filter-select .v-select__selection-text),
.filters-container.is-plain :deep(.filter-select input) {
  font-family: 'Irish Grover', cursive;
  font-size: 0.88rem;
  color: var(--ink);
}

.filters-container.is-plain :deep(.filter-select .v-field__append-inner .v-icon) {
  color: var(--ink-soft);
}

.filters-container.is-plain .view-name,
.filters-container.is-plain .sort-direction {
  border: 1.5px solid var(--field-border);
  border-radius: 10px;
  background: var(--field-bg);
  color: var(--ink);
  font-family: 'Irish Grover', cursive;
  font-size: 0.88rem;
}

.filters-container.is-plain .view-name::placeholder {
  font-style: italic;
  color: rgba(235, 211, 167, 0.55);
}

.filters-container.is-plain .view-name:focus,
.filters-container.is-plain .sort-direction:not(:disabled):hover {
  border-color: #fde68a;
  outline: none;
}

.views-inline-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
  align-items: stretch;
  gap: 0.45rem;
}

.views-inline-row .view-name {
  width: 100%;
  min-width: 0;
  padding: 0 0.65rem;
}

.filters-container.is-plain .view-btn {
  min-width: 4.5rem;
  border: 1.5px solid rgba(184, 137, 58, 0.55);
  border-radius: 10px;
  background: linear-gradient(180deg, #914712 0%, #6e3208 100%);
  color: #fdf2d8;
  font-family: 'Irish Grover', cursive;
  font-size: 0.85rem;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}

.filters-container.is-plain .view-btn.is-danger {
  background: linear-gradient(180deg, #8f2a1b, #5a130b);
  border-color: rgba(248, 113, 113, 0.45);
}

.filters-container.is-plain .view-btn:hover {
  filter: brightness(1.12);
}

.filters-container.is-plain .view-message {
  color: #fde68a;
  font-style: italic;
}

.filters-container.is-plain .buttons-row {
  justify-content: center;
  margin-left: 0;
  padding-top: 0.85rem;
  border-top: 1px solid rgba(184, 137, 58, 0.25);
}

.clear-ribbon {
  width: 100%;
  padding: 0.6rem 1.2rem;
  border: 1.5px solid rgba(184, 137, 58, 0.5);
  border-radius: 10px;
  background: rgba(143, 42, 27, 0.45);
  font-family: 'Irish Grover', cursive;
  font-size: 0.92rem;
  color: #fdf2d8;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
  cursor: pointer;
  transition:
    background 0.15s ease,
    filter 0.15s ease;
}

.clear-ribbon:hover {
  background: linear-gradient(180deg, #914712 0%, #6e3208 100%);
  filter: brightness(1.08);
}

.clear-ribbon:focus-visible {
  outline: 2px solid #fde68a;
  outline-offset: 2px;
}

/* fora do "Limpar filtros": leva ao que saiu do mural */
.archive-link {
  align-self: center;
  min-height: 44px;
  padding: 0 0.8rem;
  border: 0;
  background: none;
  font-family: var(--font-guild-body);
  font-size: 0.9rem;
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}

/* celular estreito: um filtro por linha */
@media (max-width: 420px) {
  .filter-grid {
    grid-template-columns: 1fr;
  }
}
</style>
