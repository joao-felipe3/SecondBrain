<!-- A tarefa de um projeto de estudo abre daqui o módulo dela, no Modo de Estudo. Nas outras, não aparece. -->
<template>
  <NuxtLink v-if="path" :to="path" class="task-study-link">
    <BookOpen :size="16" aria-hidden="true" />
    <slot>Estudar este módulo</slot>
  </NuxtLink>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { BookOpen } from 'lucide-vue-next';
import { isTaskDone } from '~/composables/utils/taskDates';
import type { TaskLike } from '~/models/Task';
import { useStudyLinks } from '../composables/useStudyLinks';

const props = defineProps<{ task?: TaskLike | null }>();
const { studyPathOf } = useStudyLinks();
const path = computed(() => (props.task && !isTaskDone(props.task) ? studyPathOf(props.task) : null));
</script>

<style scoped>
.task-study-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  text-decoration: none;
}
</style>
