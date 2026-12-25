<template>
  <div class="woop-tab">
    <TaskTechniques v-if="taskId" :task-id="taskId" />
    <WoopCard
      v-if="taskId"
      :task-id="taskId"
      :project-id="projectId"
      :target-name="String(task?.name ?? '')"
      :target-description="String(task?.description ?? '')"
      collapsible
    />
    <p v-else class="woop-tab-empty">Salve a tarefa primeiro para criar um plano WOOP.</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import WoopCard from '~/features/cognitive/components/WoopCard.vue';
import TaskTechniques from '~/features/mirror/components/TaskTechniques.vue';
import type { TaskLike } from '~/models/Task';

const props = defineProps<{ task?: TaskLike | null }>();

const taskId = computed(() => {
  const raw = props.task?._id ?? props.task?.id;
  return raw ? String(raw) : '';
});

const projectId = computed(() => {
  const p = props.task?.project;
  return typeof p === 'string' ? p : null;
});
</script>

<style scoped>
.woop-tab {
  padding: 0.25rem;
}
.woop-tab-empty {
  font-size: 0.84rem;
  color: #4a2810;
}
</style>
