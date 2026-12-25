<template>
  <!-- Sem tela: roda os lembretes de prazo e de inatividade enquanto o app está aberto -->
  <span hidden aria-hidden="true"></span>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';
import { useTaskStore } from '~/stores/task';
import { useSettings } from '~/composables/useSettings';
import { absencesKnown } from '~/features/absence/composables/useAbsence';
import { useDueItems } from '~/composables/useDueItems';
import { useReminders } from '~/composables/useReminders';

const taskStore = useTaskStore();
const { ensureSettings } = useSettings();
const reminders = useReminders();

onMounted(async () => {
  // as configurações, as tarefas e as ausências vêm antes do primeiro aviso, para respeitar o silêncio e a hora
  await Promise.all([ensureSettings(), taskStore.loadTasks(), absencesKnown(), useDueItems().ensure()]);
  reminders.start();
});
onBeforeUnmount(() => reminders.stop());
</script>
