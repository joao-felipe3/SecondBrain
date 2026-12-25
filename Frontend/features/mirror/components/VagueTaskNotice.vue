<template>
  <p v-if="repeats && vague && isOn('vague-task')" class="vague-notice" role="status">
    Falta de clareza tem travado as suas tarefas. Como você vai saber que esta está pronta?
    <button type="button" @click="emit('write')">Escrever agora</button>
    <WhyLink id="vague-task" />
  </p>
</template>

<script setup lang="ts">
// Aviso ao criar uma tarefa vaga (Fase 15B, item 16). Só aparece quando "Não estava claro o que fazer" virou padrão, e
// nunca impede de salvar.
import { computed, onMounted, ref } from 'vue';
import type { TaskLike } from '~/models/Task';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useSuggestions } from '~/composables/useSuggestions';
import { useApi } from '~/composables/api/useApi';
import { isVagueTask } from '~/features/mirror/utils/vagueTask';

const { isOn } = useSuggestions();

const props = defineProps<{ task: TaskLike }>();
const emit = defineEmits<{ write: [] }>();

const repeats = ref(false);
/** Um formulário ainda em branco não é uma tarefa vaga. */
const vague = computed(() => Boolean(props.task.name?.trim()) && isVagueTask(props.task));

onMounted(async () => {
  const { data } = await useApi('/mirror/patterns/unclear').get<{ repeats: boolean }>();
  repeats.value = data?.repeats === true;
});
</script>

<style scoped>
.vague-notice {
  margin: 0.5rem 0;
  padding: 0.45rem 0.65rem;
  border: 1px solid rgba(110, 50, 8, 0.4);
  border-radius: 8px;
  background: rgba(255, 246, 220, 0.85);
  color: #3a1c08;
  font-family: 'Poppins', sans-serif;
  font-size: 0.82rem;
  line-height: 1.35;
}
.vague-notice button {
  padding: 0;
  border: 0;
  background: none;
  color: #6e1a0c;
  font: inherit;
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
}
.vague-notice button:focus-visible {
  outline: 2px solid #8b2615;
  outline-offset: 2px;
}
</style>
