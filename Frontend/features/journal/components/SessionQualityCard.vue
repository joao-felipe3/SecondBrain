<template>
  <!-- opcional e discreto: some sozinho, e espera a vez da pergunta do esforço, que usa o mesmo lugar -->
  <aside
    v-if="visible"
    class="card"
    role="group"
    aria-labelledby="quality-title"
    @pointerenter="stop"
    @pointerleave="start"
    @focusin="stop"
    @focusout="start"
  >
    <div class="text">
      <strong id="quality-title">Como foi esta sessão?</strong>
      <span v-if="taskName">{{ taskName }}</span>
      <WhyLink id="effort-question" text="Por que perguntar?" />
    </div>
    <QualityScale :value="null" label="Qualidade da sessão" @rate="answer" />
    <button type="button" class="close" aria-label="Agora não" @click="dismiss">✕</button>
  </aside>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue';
import QualityScale from './QualityScale.vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useSuggestions } from '~/composables/useSuggestions';
import { useEffortPrompt } from '~/composables/useEffortPrompt';
import { FRESH_MS, useSessionQuality } from '~/composables/useSessionQuality';
import { isLootDropOpen } from '~/features/loot/composables/useLootDrops';
import { useTaskStore } from '~/stores/task';

const HIDE_AFTER_MS = 30_000;

const { isOn } = useSuggestions();
const { prompt, answer, dismiss } = useSessionQuality();
const { prompt: effort } = useEffortPrompt();
const taskStore = useTaskStore();
const visible = computed(
  () => !!prompt.value && !effort.value && !isLootDropOpen.value && isOn('effort-question'),
);
const taskName = computed(() => {
  const id = prompt.value?.taskId;
  return id ? (taskStore.tasks.find((task) => String(task._id) === id)?.name ?? '') : '';
});

let timer: ReturnType<typeof setTimeout> | null = null;
function stop() {
  if (timer) clearTimeout(timer);
  timer = null;
}
function start() {
  stop();
  if (visible.value) timer = setTimeout(dismiss, HIDE_AFTER_MS);
}
watch(
  () => (visible.value ? prompt.value?.sessionId : null),
  (id) => {
    if (id && Date.now() - prompt.value!.at > FRESH_MS) return dismiss();
    start();
  },
  { immediate: true },
);
onBeforeUnmount(stop);
</script>

<style scoped>
.card {
  position: fixed;
  left: 50%;
  bottom: 18px;
  z-index: 965;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  width: min(430px, calc(100vw - 32px));
  box-sizing: border-box;
  padding: 12px 48px 12px 14px;
  transform: translateX(-50%);
  color: #35190a;
  background: radial-gradient(ellipse at top left, #f7dfae 0%, #e7c582 100%);
  border: 2.5px solid #6a4520;
  border-radius: 12px;
  box-shadow: 0 12px 30px rgba(10, 4, 0, 0.45);
}
.text {
  display: flex;
  flex: 1 1 150px;
  flex-direction: column;
  min-width: 0;
}
.text strong {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.95rem;
}
.text span {
  overflow: hidden;
  font-size: 0.85rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.close {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 2.2rem;
  height: 2.2rem;
  border: 0;
  border-radius: 7px;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.close:focus-visible {
  outline: 2px solid #6a4520;
  outline-offset: 1px;
}

/* no celular fica acima da barra de baixo */
html.is-phone .card {
  bottom: calc(var(--phone-bar) + 18px);
}

html.is-phone .close {
  width: 44px;
  height: 44px;
}
</style>
