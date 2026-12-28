<!--
  Correção rápida após concluir tarefa (Fase 16, item 21): "Foi fácil / Na medida / Foi difícil".
  Alimenta o nivelamento dinâmico de Flow (item 18), funciona mesmo com o jogo desligado e nunca bloqueia.
-->
<template>
  <section
    v-if="taskId && isOn('flow-leveling')"
    class="flow-feedback"
    role="group"
    aria-label="Calibrar nível de desafio"
  >
    <header class="head">
      <h3>Como foi o nível de desafio?</h3>
      <WhyLink id="flow-leveling" :detail="whyDetail" text="Por que perguntar?" />
    </header>
    <div class="choices">
      <button
        v-for="opt in FLOW_VERDICT_OPTIONS"
        :key="opt.value"
        type="button"
        class="choice"
        :class="{ 'is-active': chosen === opt.value }"
        :aria-pressed="chosen === opt.value"
        :disabled="busy"
        @click="pick(opt.value)"
      >
        {{ opt.label }}
      </button>
    </div>
    <p v-if="chosen" class="status" role="status">
      Calibrado como “{{ FLOW_VERDICT_LABEL[chosen] }}”. Você pode ajustar com 1 toque.
    </p>
    <p v-else-if="failed" class="status is-error" role="status">
      Não foi possível guardar a calibração agora.
    </p>
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useApi } from '~/composables/api/useApi';
import { useSuggestions } from '~/composables/useSuggestions';
import {
  FLOW_VERDICT_LABEL,
  FLOW_VERDICT_OPTIONS,
  type FlowLevelingView,
  type FlowVerdict,
} from '~/features/mirror/utils/flowLeveling';

const props = defineProps<{
  taskId: string | null;
  difficulty?: number | null;
}>();

const { isOn } = useSuggestions();
const chosen = ref<FlowVerdict | null>(null);
const whyDetail = ref('');
const busy = ref(false);
const failed = ref(false);

watch(
  () => props.taskId,
  () => {
    chosen.value = null;
    whyDetail.value = '';
    failed.value = false;
  },
);

async function pick(verdict: FlowVerdict) {
  if (!props.taskId || busy.value) return;
  busy.value = true;
  failed.value = false;
  const payload: { taskId: string; verdict: FlowVerdict; difficulty?: number } = {
    taskId: props.taskId,
    verdict,
  };
  if (typeof props.difficulty === 'number' && props.difficulty >= 1 && props.difficulty <= 5) {
    payload.difficulty = Math.round(props.difficulty);
  }
  const { data, error } = await useApi('/mirror/flow/feedback').post<FlowLevelingView>(payload);
  busy.value = false;
  if (error || !data) {
    failed.value = true;
    return;
  }
  chosen.value = verdict;
  whyDetail.value = data.whyDetail ?? '';
}
</script>

<style scoped>
.flow-feedback {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid rgba(106, 69, 32, 0.22);
  background: rgba(244, 228, 193, 0.45);
}
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 10px;
}
.head h3 {
  margin: 0;
  font-size: 0.92rem;
  font-weight: 700;
  color: #3d1f08;
}
.choices {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.choice {
  min-height: 36px;
  padding: 4px 12px;
  border: 1.5px solid #7c4d20;
  border-radius: 999px;
  background: #fbf2dc;
  color: #3d1f08;
  font: inherit;
  font-size: 0.86rem;
  font-weight: 600;
  cursor: pointer;
}
.choice.is-active {
  border-color: #5b2e0c;
  background: #5b2e0c;
  color: #fff6e0;
}
.choice:disabled {
  opacity: 0.6;
  cursor: default;
}
.status {
  margin: 0;
  font-size: 0.82rem;
  color: #5c3a1e;
}
.status.is-error {
  color: #9a2114;
}
</style>
