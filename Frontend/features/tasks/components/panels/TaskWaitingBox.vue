<!-- "Aguardando" na folha da tarefa: de quem ou do quê ela depende e quando cobrar. Grava na hora, sem o "Salvar". -->
<template>
  <section v-if="visible" class="waiting-box" aria-label="Aguardando">
    <template v-if="waiting && !editing">
      <p role="status">
        <strong>⏳ {{ waitingText(task) }}</strong>
        <template v-if="task.waiting"> desde {{ shortDay(task.waiting.since) }}</template
        >.
        <template v-if="followUp"> {{ followUp }}.</template>
      </p>
      <p class="hint">Enquanto espera, não vence, não pune e não entra no plano do dia.</p>
      <div class="actions">
        <button type="button" class="is-main" :disabled="busy" @click="arrived">Chegou</button>
        <button type="button" :disabled="busy" @click="edit">Mudar</button>
      </div>
    </template>

    <form v-else-if="editing" novalidate @submit.prevent="start">
      <label>
        <span>De quem ou do que ela depende?</span>
        <input ref="whoEl" v-model="who" type="text" maxlength="120" placeholder="Resposta da Ana" />
      </label>
      <label>
        <span>Cobrar em (opcional)</span>
        <input v-model="followUpOn" type="date" />
      </label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="actions">
        <button type="submit" class="is-main" :disabled="busy">
          {{ waiting ? 'Guardar' : 'Pôr em espera' }}
        </button>
        <button type="button" @click="editing = false">Voltar</button>
      </div>
    </form>

    <button v-else type="button" class="open" @click="edit">⏳ Depende de alguém ou de algo?</button>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { apiErrorMessage } from '~/composables/api/http';
import { notify } from '~/composables/ui/useNotice';
import { todayKey } from '~/composables/utils/dayKeys';
import { isTaskDone } from '~/composables/utils/taskDates';
import { isPutAway } from '~/composables/utils/taskShelf';
import { followUpText, isWaiting, shortDay, waitingText } from '~/composables/utils/waiting';
import { isHabitTask } from '~/features/tasks/composables/kanbanRules';
import { useTaskDraft } from '~/features/tasks/composables/useTaskDraft';
import { useTaskStore } from '~/stores/task';
import type { Task, TaskLike } from '~/models/Task';

/** O rascunho da folha: o que muda aqui muda nele também, para o "Salvar" não desfazer. */
const props = defineProps<{ task: TaskLike }>();
const { edit: editDraft } = useTaskDraft(() => props.task);
const taskStore = useTaskStore();

const id = computed(() => String(props.task?._id ?? props.task?.id ?? ''));
const visible = computed(
  () => !!id.value && !isTaskDone(props.task) && !isHabitTask(props.task) && !isPutAway(props.task),
);
const waiting = computed(() => isWaiting(props.task));
const followUp = computed(() => followUpText(props.task, todayKey()));

const editing = ref(false);
const who = ref('');
const followUpOn = ref('');
const error = ref('');
const busy = ref(false);
const whoEl = ref<HTMLInputElement | null>(null);

function edit() {
  who.value = props.task.waiting?.for ?? '';
  followUpOn.value = props.task.waiting?.followUpOn ?? '';
  error.value = '';
  editing.value = true;
  void nextTick(() => whoEl.value?.focus());
}

async function run(change: () => Promise<Task>, failure: string): Promise<boolean> {
  busy.value = true;
  error.value = '';
  try {
    const saved = await change();
    const { shelf, waiting: to, late, deadline } = saved;
    // o prazo escolhido e ainda não salvo fica como está; só o que o servidor mudou entra
    editDraft({ shelf, waiting: to, late, ...(shelf ? {} : { deadline }) });
    return true;
  } catch (cause) {
    error.value = apiErrorMessage(cause, failure);
    return false;
  } finally {
    busy.value = false;
  }
}

async function start() {
  if (!who.value.trim()) {
    error.value = 'Diga de quem ou do que a tarefa depende.';
    return;
  }
  const done = await run(
    () => taskStore.startWaiting(id.value, { for: who.value.trim(), followUpOn: followUpOn.value }),
    'Não foi possível guardar a espera.',
  );
  if (done) editing.value = false;
}

async function arrived() {
  const done = await run(() => taskStore.endWaiting(id.value), '');
  if (done) notify('De volta ao mural, valendo de novo.', 'success');
  else notify('Não foi possível tirar da espera agora. Tente de novo.', 'error');
}
</script>

<style scoped>
.waiting-box {
  display: grid;
  gap: 8px;
  color: #2e1606;
}

p {
  margin: 0;
  overflow-wrap: anywhere;
}

.hint {
  color: #5a3820;
  font-size: 0.88em;
}

.error {
  color: #8b1c1c;
  font-weight: 700;
}

form {
  display: grid;
  gap: 8px;
}

label {
  display: grid;
  gap: 3px;
}

input {
  box-sizing: border-box;
  width: 100%;
  min-height: 40px;
  padding: 5px 10px;
  border: 1.5px solid rgba(110, 50, 8, 0.55);
  border-radius: 6px;
  background: rgba(255, 250, 235, 0.8);
  color: #2e1606;
  /* menos de 16px faz o iPhone dar zoom ao tocar no campo */
  font: 500 1rem var(--font-guild-body, sans-serif);
}

input::placeholder {
  color: #7d6343;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

button {
  min-height: 36px;
  padding: 4px 14px;
  border: 1.5px solid rgba(110, 50, 8, 0.55);
  border-radius: 7px;
  background: rgba(250, 236, 198, 0.75);
  color: #6e1a0c;
  font: inherit;
  cursor: pointer;
}

button.is-main {
  border-color: #4e2204;
  background: #7c3f09;
  color: #fdf2d8;
}

button.open {
  justify-self: start;
}

button:hover:not(:disabled) {
  filter: brightness(1.06);
}

button:disabled {
  opacity: 0.55;
}

button:focus-visible,
input:focus-visible {
  outline: 2px solid #8b2615;
  outline-offset: 1px;
}
</style>
