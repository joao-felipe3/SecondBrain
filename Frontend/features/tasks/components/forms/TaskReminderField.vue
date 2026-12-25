<!-- "Me lembrar": data e hora do aviso, separadas do prazo. Vale ao salvar a ficha. Se a hora já chegou, traz os botões. -->
<template>
  <section v-if="!isTaskDone(task)" class="reminder-field" aria-label="Lembrete">
    <div v-if="rang" class="rang">
      <strong role="status">🔔 {{ reminderTitle(task.reminder!.at) }}</strong>
      <div class="actions">
        <button type="button" class="is-main" :disabled="busy" @click="conclude">Concluir</button>
        <button type="button" :disabled="busy" @click="snooze">Adiar 1 h</button>
      </div>
    </div>

    <template v-if="at || open">
      <div class="line">
        <label>
          <span>Lembrar em</span>
          <input
            type="date"
            aria-label="Dia do lembrete"
            :value="day"
            @change="set(($event.target as HTMLInputElement).value, time)"
          />
        </label>
        <label>
          <span>às</span>
          <input
            type="time"
            aria-label="Hora do lembrete"
            :value="time"
            @change="set(day, ($event.target as HTMLInputElement).value)"
          />
        </label>
        <button type="button" @click="clear">Tirar</button>
      </div>
      <p v-if="!rang" class="hint">{{ hint }}</p>
    </template>
    <button v-else type="button" class="open" @click="start">🔔 Me lembrar num dia e hora</button>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { notify } from '~/composables/ui/useNotice';
import { usePushNotifications } from '~/composables/usePushNotifications';
import { useSettings } from '~/composables/useSettings';
import { dayKey } from '~/composables/utils/dayKeys';
import {
  reminderRang,
  reminderTitle,
  suggestedReminder,
  timeOf,
  whenText,
} from '~/composables/utils/taskReminder';
import { isTaskDone } from '~/composables/utils/taskDates';
import { useTaskDraft } from '~/features/tasks/composables/useTaskDraft';
import { useTaskStore } from '~/stores/task';
import type { TaskLike } from '~/models/Task';

/** O rascunho da folha: `remindAt` só existe nele quando a pessoa mexeu no lembrete. */
const props = defineProps<{ task: TaskLike }>();
const { edit } = useTaskDraft(() => props.task);
const emit = defineEmits<{ close: [] }>();
const taskStore = useTaskStore();
const { effective } = useSettings();
const { subscribed, checkThisDevice } = usePushNotifications();

const id = computed(() => String(props.task?._id ?? props.task?.id ?? ''));
const at = computed<Date | null>(() => {
  const value = props.task.remindAt === undefined ? props.task.reminder?.at : props.task.remindAt;
  return value ? new Date(value) : null;
});
const day = computed(() => (at.value ? dayKey(at.value) : ''));
const time = computed(() => (at.value ? timeOf(at.value) : ''));
const rang = computed(
  () => Boolean(id.value) && props.task.remindAt === undefined && reminderRang(props.task),
);
/** Um campo apagado pela metade continua à vista. */
const open = ref(false);
const busy = ref(false);

const hint = computed(() => {
  if (effective.value.silenceNotifications) {
    return 'As notificações estão silenciadas nas Configurações: enquanto estiverem, este não toca.';
  }
  if (props.task.remindAt && at.value && at.value <= new Date()) {
    return 'Essa hora já passou: o aviso sai assim que você salvar.';
  }
  const always = 'Toca mesmo no seu horário de silêncio.';
  return subscribed.value && effective.value.pushNotificationsEnabled
    ? always
    : `${always} Com o app fechado, só chega se este aparelho estiver ativado em Configurações, Jogo.`;
});

onMounted(() => void checkThisDevice().catch(() => undefined));

function start() {
  open.value = true;
  edit({ remindAt: suggestedReminder(props.task).toISOString() });
}

function set(newDay: string, newTime: string) {
  if (!newDay || !newTime) return;
  const chosen = new Date(`${newDay}T${newTime}`);
  if (!Number.isNaN(chosen.getTime())) edit({ remindAt: chosen.toISOString() });
}

function clear() {
  open.value = false;
  // `null` tira também no servidor
  edit({ remindAt: props.task.reminder ? null : undefined });
}

async function conclude() {
  busy.value = true;
  const done = await taskStore.concludeTask(id.value);
  busy.value = false;
  if (done) emit('close');
}

async function snooze() {
  busy.value = true;
  try {
    const { reminder } = await taskStore.snoozeReminder(id.value);
    edit({ reminder });
    notify(`Lembro de novo ${whenText(reminder!.at)}.`, 'success');
  } catch {
    notify('Não foi possível adiar o lembrete agora. Tente de novo.', 'error');
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.reminder-field {
  display: grid;
  gap: 6px;
  padding: 8px 10px;
  border: 1.5px solid rgba(92, 58, 30, 0.3);
  border-radius: 9px;
  background: rgba(92, 58, 30, 0.07);
  color: #3e2207;
  font-size: 0.85rem;
}

.rang {
  display: grid;
  gap: 6px;
}

.line,
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
}

label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

input {
  min-width: 0;
  min-height: 34px;
  padding: 3px 7px;
  border: 1.5px solid rgba(92, 58, 30, 0.42);
  border-radius: 7px;
  background: rgba(253, 246, 226, 0.75);
  color: #3a1c08;
  /* menos de 16px faz o iPhone dar zoom ao tocar no campo */
  font: 500 1rem var(--font-guild-body, sans-serif);
}

.hint {
  margin: 0;
  color: #5c3a1e;
  font-size: 0.78rem;
  line-height: 1.35;
}

button {
  min-height: 34px;
  padding: 3px 12px;
  border: 1.5px solid rgba(92, 58, 30, 0.42);
  border-radius: 7px;
  background: rgba(253, 246, 226, 0.6);
  color: #4a2810;
  font: inherit;
  cursor: pointer;
}

button.is-main {
  border-color: #5a2806;
  background: linear-gradient(180deg, #914712 0%, #6e3208 100%);
  color: #fdf2d8;
}

button.open {
  justify-self: start;
  border: 0;
  background: none;
  text-align: left;
}

button:hover:not(:disabled) {
  filter: brightness(1.06);
}

button:disabled {
  opacity: 0.55;
}

.reminder-field :focus-visible {
  outline: 2px solid #6e3208;
  outline-offset: 2px;
}
</style>
