<template>
  <div class="source-rules">
    <h3>Registrar sem perguntar</h3>
    <p>
      Tempo e passos entram sozinhos, e dá para desfazer no “Encerrar o dia”. Concluir a tarefa sempre
      pergunta.
    </p>
    <ul>
      <li v-for="rule in rules" :key="rule.source">
        <label>
          <input
            type="checkbox"
            :checked="rule.automatic"
            :disabled="busy"
            @change="toggle(rule, ($event.target as HTMLInputElement).checked)"
          />
          {{ rule.name }}
        </label>
        <span v-if="rule.muted">
          Parou de sugerir: você descartou as últimas.
          <button type="button" :disabled="busy" @click="resume(rule)">Voltar a sugerir</button>
        </span>
      </li>
    </ul>
    <p v-if="notice" role="status">{{ notice }}</p>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useApi } from '~/composables/api/useApi';
import type { SourceRule } from '~/features/progress/utils/taskLinks';

const props = defineProps<{ taskId: string; sources: SourceRule[] }>();

const rules = ref<SourceRule[]>([]);
const busy = ref(false);
const notice = ref('');
watch(
  () => props.sources,
  (sources) => {
    rules.value = sources.map((source) => ({ ...source }));
    notice.value = '';
  },
  { immediate: true },
);

const url = (rule: SourceRule) => `/progress/tasks/${props.taskId}/sources/${rule.source}`;

async function toggle(rule: SourceRule, automatic: boolean) {
  busy.value = true;
  notice.value = '';
  rule.automatic = automatic;
  const { error } = await useApi(url(rule)).patch({ automatic });
  busy.value = false;
  if (!error) return;
  rule.automatic = !automatic;
  notice.value = 'Não foi possível mudar a regra.';
}

async function resume(rule: SourceRule) {
  busy.value = true;
  notice.value = '';
  const { error } = await useApi(`${url(rule)}/resume`).post({});
  busy.value = false;
  if (error) notice.value = 'Não foi possível voltar a sugerir.';
  else rule.muted = false;
}
</script>

<style scoped>
.source-rules {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
h3 {
  margin: 0;
  font-size: 0.85rem;
}
p,
span {
  margin: 0;
  color: #5a3818;
  font-size: 0.8rem;
  line-height: 1.35;
}
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 0.8rem;
  font-size: 0.88rem;
}
label {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  min-height: 32px;
}
input {
  width: 17px;
  height: 17px;
  accent-color: #6e3208;
}
button {
  padding: 0.3rem 0.2rem;
  border: 0;
  background: none;
  color: #6e3208;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}
button:focus-visible,
input:focus-visible {
  outline: 2px solid #8b2615;
  outline-offset: 2px;
}
</style>
