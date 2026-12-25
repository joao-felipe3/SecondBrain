<!-- O que venceria num período de ausência. O prazo gravado não muda. -->
<template>
  <details v-if="tasks.length" class="due">
    <summary>
      {{ tasks.length === 1 ? '1 tarefa venceria' : `${tasks.length} tarefas venceriam` }} nesses dias
    </summary>
    <ul>
      <li v-for="task in tasks" :key="task._id">
        <span>{{ shortDay(taskDayKey(task)!) }}</span> {{ task.name }}
      </li>
    </ul>
    <p>Elas passam a contar no seu primeiro dia de volta.</p>
  </details>
</template>

<script setup lang="ts">
import { taskDayKey } from '~/composables/utils/taskDates';
import { shortDay } from '~/composables/utils/waiting';
import type { TaskLike } from '~/models/Task';

defineProps<{ tasks: TaskLike[] }>();
</script>

<style scoped>
.due {
  font-size: 0.85rem;
  color: var(--ink-soft);
}

summary {
  width: max-content;
  max-width: 100%;
  min-height: 2rem;
  line-height: 2rem;
  cursor: pointer;
}

ul {
  margin: 0;
  padding: 0 0 0 1rem;
  list-style: none;
}

li {
  overflow-wrap: anywhere;
  line-height: 1.6;
}

li span {
  color: var(--accent);
}

p {
  margin: 0.2rem 0 0 1rem;
  font-style: italic;
}

summary:focus-visible {
  outline: 2px solid #d4a537;
}

@media (max-width: 600px) {
  summary {
    min-height: 44px;
    line-height: 44px;
  }
}
</style>
