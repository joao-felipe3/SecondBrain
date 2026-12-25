<!--
  O último passo da Revisão da semana (Fase 17B, item 11): até três prioridades, tiradas do que vence, de qualquer tarefa
  aberta ou escritas na hora. Cada mudança já fica guardada.
-->
<template>
  <h4 class="wr-sub">Prioridades da semana <small>até 3, à vista no plano de cada dia</small></h4>
  <ol v-if="chosen.length" class="wr-list" aria-label="Prioridades escolhidas">
    <li v-for="(item, index) in chosen" :key="item.id" class="wr-item is-priority">
      <span class="number" aria-hidden="true">{{ index + 1 }}</span>
      <span class="wr-name">{{ item.name }}</span>
      <button
        type="button"
        class="wr-link"
        :aria-label="`Tirar “${item.name}” das prioridades`"
        :disabled="saving"
        @click="remove(item.id)"
      >
        Tirar
      </button>
    </li>
  </ol>
  <form v-if="!isFull" class="add" @submit.prevent="addTyped">
    <input
      v-model="typed"
      class="field"
      type="text"
      maxlength="140"
      :list="listId"
      placeholder="Escreva, ou escolha uma tarefa"
      aria-label="Nova prioridade"
    />
    <datalist :id="listId">
      <option v-for="task in candidates" :key="task._id" :value="task.name" />
    </datalist>
    <button type="submit" class="wr-btn" :disabled="!typed.trim() || saving">Adicionar</button>
  </form>

  <h4 class="wr-sub">Vence nos próximos 7 dias</h4>
  <p v-if="!nextWeek.length" class="wr-empty">Nada vence nos próximos 7 dias.</p>
  <ul v-else class="wr-list">
    <li v-for="{ task, day } in nextWeek" :key="task._id" class="wr-item">
      <span class="wr-name">{{ task.name }}</span>
      <span class="wr-chip">{{ shortDay(day) }}</span>
      <button
        v-if="!isChosen(task)"
        type="button"
        class="wr-link"
        :aria-label="`Priorizar “${task.name}”`"
        :disabled="isFull || saving"
        @click="add({ name: task.name, taskId: String(task._id) })"
      >
        Priorizar
      </button>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue';
import { isTaskDone } from '~/composables/utils/taskDates';
import { isOutOfPlay } from '~/composables/utils/waiting';
import { shortDay } from '~/composables/utils/weeklyReviewSummary';
import { MAX_PRIORITIES, useWeekPriorities, type PriorityChoice } from '~/composables/useWeekPriorities';
import { useTaskStore } from '~/stores/task';

defineProps<{ nextWeek: Array<{ task: any; day: string }> }>();

const taskStore = useTaskStore();
const { items, saving, ensure, choose } = useWeekPriorities();
onMounted(() => void ensure());

/** O que já foi feito sai e abre lugar. O que ficou da última vez continua, até a pessoa tirar. */
const chosen = computed(() => items.value.filter((item) => !item.done));
const isFull = computed(() => chosen.value.length >= MAX_PRIORITIES);
const isChosen = (task: any) => chosen.value.some(({ taskId }) => taskId === String(task._id));

const typed = ref('');
const listId = useId();
/** Os modelos de hábito não são tarefas de fazer. */
const candidates = computed(() =>
  (taskStore.tasks as any[]).filter(
    (task) =>
      task?.name && !isTaskDone(task) && !isOutOfPlay(task) && !task.recurringRule && !isChosen(task),
  ),
);

const add = (choice: PriorityChoice) => choose([...chosen.value, choice]);
const remove = (id: string) => choose(chosen.value.filter((item) => item.id !== id));

async function addTyped() {
  const name = typed.value.trim();
  if (!name) return;
  const task = candidates.value.find((other) => other.name === name);
  if (await add({ name, taskId: task ? String(task._id) : null })) typed.value = '';
}

defineExpose({
  /** Concluir a revisão renova por mais uma semana o que continuou na lista. */
  renew: async () => {
    if (chosen.value.length) await choose(chosen.value);
  },
});
</script>

<style scoped src="./weekly-review.css"></style>
<style scoped>
.wr-sub small {
  font-family: 'IM Fell English', Georgia, serif;
  font-size: 1.05rem;
  font-style: italic;
}

html.is-phone .wr-sub small {
  font-family: inherit;
  font-size: 0.875rem;
  font-weight: 400;
}

.is-priority {
  border-color: rgba(142, 20, 8, 0.65);
}

.number {
  display: grid;
  place-items: center;
  width: 1.8rem;
  height: 1.8rem;
  border-radius: 47% 53% 45% 55% / 52% 46% 54% 48%;
  background: radial-gradient(circle at 36% 30%, #d25540, #96241a 55%, #5c0f0a);
  color: #f6e4bd;
}

.add {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 0.8rem;
  margin-top: 0.6rem;
}

.field {
  flex: 1 1 14rem;
  min-width: 0;
  min-height: 44px;
  padding: 0 0.75rem;
  border: 2px solid rgba(36, 16, 2, 0.5);
  border-radius: 7px 11px 8px 10px;
  background: #fff7de;
  color: var(--ink);
  color-scheme: light;
  font: inherit;
  font-size: 1.2rem;
}
</style>
