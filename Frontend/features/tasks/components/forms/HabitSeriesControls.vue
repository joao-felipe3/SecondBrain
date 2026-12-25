<template>
  <div v-if="summary" class="series-controls" role="group" aria-label="Situação do hábito">
    <span class="series-state">{{ STATE_TEXT[summary.state] }}</span>
    <template v-if="summary.state === 'active'">
      <button type="button" class="series-btn" :disabled="busy" @click="pause">Pausar</button>
      <button type="button" class="series-btn is-end" :disabled="busy" @click="end">
        Encerrar hábito
      </button>
    </template>
    <template v-else>
      <button type="button" class="series-btn" :disabled="busy" @click="resume">Retomar</button>
      <button
        v-if="summary.state === 'paused'"
        type="button"
        class="series-btn is-end"
        :disabled="busy"
        @click="end"
      >
        Encerrar hábito
      </button>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import { notify } from '~/composables/ui/useNotice';
import { useTaskStore } from '~/stores/task';
import type { TaskLike } from '~/models/Task';

const props = defineProps<{ task: TaskLike }>();
/** A série mudou no servidor: a folha aberta mostra dados velhos (ou uma ocorrência que saiu) e deve fechar. */
const emit = defineEmits<{ changed: [] }>();

const STATE_TEXT = {
  active: 'Hábito ativo',
  paused: 'Hábito pausado: a sequência está guardada',
  ended: 'Hábito encerrado: o histórico continua aqui',
};

const taskStore = useTaskStore();
const busy = ref(false);
const summary = computed(() =>
  props.task?.parentRecurringId ? taskStore.getHabitSummary(props.task.parentRecurringId) : null,
);

// a folha pode abrir sem o mural ter pedido o painel (pelo calendário, por um link)
onMounted(() => {
  if (!taskStore.habitsDashboard) void taskStore.loadHabitsDashboard();
});

async function run(action: 'pause' | 'resume' | 'end', done: string) {
  busy.value = true;
  try {
    const result = await taskStore.changeHabitSeries(String(props.task._id ?? props.task.id), action);
    if (result.success) {
      notify(done, 'success');
      emit('changed');
    } else {
      notify('Não foi possível mudar o hábito agora. Tente de novo.', 'error');
    }
  } finally {
    busy.value = false;
  }
}

const pause = () => run('pause', 'Hábito pausado. A sequência fica guardada até você retomar.');
const resume = () => run('resume', 'Hábito retomado, de hoje em diante.');

async function end() {
  const confirmed = await askConfirm({
    title: 'Encerrar hábito?',
    message:
      'Ele para de se repetir e a ocorrência aberta sai do mural, a não ser que você já tenha começado.\n\nO que você já fez continua no histórico, e dá para retomar depois.',
    confirmText: 'Encerrar',
  });
  if (confirmed) await run('end', 'Hábito encerrado. O histórico foi mantido.');
}
</script>

<style scoped>
.series-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  color: #3e2207;
  font-family: 'Irish Grover', cursive;
  font-size: 0.85rem;
}

.series-state {
  flex: 1 1 9rem;
}

.series-btn {
  padding: 4px 10px;
  border: 1.5px solid rgba(92, 58, 30, 0.42);
  border-radius: 7px;
  background: rgba(253, 246, 226, 0.7);
  color: #4a2810;
  font: inherit;
  cursor: pointer;
}

.series-btn:hover:not(:disabled) {
  background: rgba(253, 246, 226, 1);
}

.series-btn.is-end {
  color: #8a1f14;
}

.series-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.series-btn:focus-visible {
  outline: 2px solid #6e3208;
  outline-offset: 2px;
}
</style>
