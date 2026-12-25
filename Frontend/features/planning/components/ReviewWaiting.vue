<!-- "Aguardando" na Revisão da semana (Fase 17B, item 24): o que depende de alguém, com o dia de cobrar primeiro. -->
<template>
  <p v-if="!tasks.length" class="wr-empty">Você não está esperando nada de ninguém.</p>
  <ul v-else class="wr-list">
    <li v-for="task in tasks" :key="task._id" class="wr-item">
      <span class="wr-entry">
        <span class="wr-name">{{ task.name }}</span>
        <small>{{ [waitingText(task), followUpText(task, today)].filter(Boolean).join(' · ') }}</small>
      </span>
      <span class="wr-pair">
        <button type="button" class="wr-btn" :disabled="busy" @click="arrived(task)">Chegou</button>
        <button type="button" class="wr-link" :disabled="busy" @click="askLater(task)">
          Cobrar em {{ shortDay(nextWeek) }}
        </button>
      </span>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { apiErrorMessage } from '~/composables/api/http';
import { notify } from '~/composables/ui/useNotice';
import { addDays, type DayKey } from '~/composables/utils/dayKeys';
import { followUpText, isWaiting, shortDay, waitingText } from '~/composables/utils/waiting';
import { useTaskStore } from '~/stores/task';
import type { Task } from '~/models/Task';

const props = defineProps<{ today: DayKey }>();

const taskStore = useTaskStore();
const busy = ref(false);
const nextWeek = computed(() => addDays(props.today, 7));
/** Quem não tem dia de cobrar fica no fim. */
const dueDay = (task: Task): string => task.waiting?.followUpOn ?? '9999';
const tasks = computed(() =>
  taskStore.tasks.filter(isWaiting).sort((a, b) => dueDay(a).localeCompare(dueDay(b))),
);

async function run(change: () => Promise<unknown>, text: string) {
  busy.value = true;
  try {
    await change();
    notify(text, 'success');
  } catch (error) {
    notify(apiErrorMessage(error, 'Não foi possível mudar agora.'), 'error');
  } finally {
    busy.value = false;
  }
}
const arrived = (task: Task) =>
  run(() => taskStore.endWaiting(task._id), `“${task.name}” voltou a valer.`);
const askLater = (task: Task) =>
  run(
    () =>
      taskStore.startWaiting(task._id, {
        for: task.waiting?.for ?? 'alguém',
        followUpOn: nextWeek.value,
      }),
    `Cobrar “${task.name}” em ${shortDay(nextWeek.value)}.`,
  );
</script>

<style scoped src="./weekly-review.css"></style>
