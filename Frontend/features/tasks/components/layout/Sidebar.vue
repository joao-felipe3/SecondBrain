<template>
  <!-- `docked`: coluna lateral antiga; `board`: conteúdo da prancha/gaveta do Mural de Contratos -->
  <component :is="variant === 'board' ? 'div' : VCol" v-bind="rootAttrs">
    <TaskFiltersPanel
      :variant="variant === 'board' ? 'plain' : 'wood'"
      :projects="projects"
      :project-filter="projectFilter"
      :type-filter="typeFilter"
      :priority-filter="priorityFilter"
      @update:project-filter="$emit('update:projectFilter', $event)"
      @update:type-filter="$emit('update:typeFilter', $event)"
      @update:priority-filter="$emit('update:priorityFilter', $event)"
    />
  </component>
</template>

<script setup>
import TaskProjectList from '~/features/tasks/components/widgets/ProjectList.vue';
import TaskFiltersPanel from '~/features/tasks/components/widgets/FiltersPanel.vue';
import TaskCalendar from '~/features/tasks/components/widgets/Calendar.vue';
import WoodPanel from '~/components/ui/panels/WoodPanel.vue';
import { computed } from 'vue';
import { VCol } from 'vuetify/components';

const props = defineProps({
  projects: Array,
  projectFilter: String,
  typeFilter: String,
  priorityFilter: String,
  variant: {
    type: String,
    default: 'docked',
  },
});

const rootAttrs = computed(() =>
  props.variant === 'board'
    ? { class: 'task-sidebar-board' }
    : { cols: 3, class: 'py-1 d-flex flex-column justify-center task-sidebar' },
);

defineEmits(['update:projectFilter', 'update:typeFilter', 'update:priorityFilter']);
</script>

<style scoped>
.task-sidebar {
  min-height: 60vh;
  overflow: visible;
  margin-left: -2%;
  margin-top: -3%;
  z-index: 2;
}

@media (max-width: 960px) {
  .task-sidebar {
    min-height: 100vh;
  }
}

@media (orientation: landscape) and (max-height: 600px) {
  .task-sidebar {
    max-height: 100vh;
    overflow-y: auto;
  }
}

.task-sidebar-board {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
</style>
