<template>
  <!-- RPE da missão concluída (Fase 14, item 16): um toque de 1 a 10, opcional, some sozinho -->
  <aside
    v-if="visible && prompt"
    class="effort"
    role="group"
    aria-labelledby="effort-title"
    @pointerenter="stop"
    @pointerleave="start"
    @focusin="stop"
    @focusout="start"
  >
    <header class="head">
      <strong id="effort-title" class="title">O quanto isso drenou sua barra?</strong>
      <button type="button" class="close" aria-label="Agora não" @click="dismiss">✕</button>
    </header>
    <p class="task">{{ prompt.taskName }}</p>
    <div class="scale">
      <button
        v-for="n in 10"
        :key="n"
        type="button"
        class="step"
        :aria-label="`Esforço ${n} de 10`"
        @click="answer(n)"
      >
        {{ n }}
      </button>
    </div>
    <p class="ends" aria-hidden="true"><span>quase nada</span><span>me esgotou</span></p>
    <WhyLink id="effort-question" text="Por que perguntar?" />
  </aside>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useSuggestions } from '~/composables/useSuggestions';
import { useEffortPrompt } from '~/composables/useEffortPrompt';
import { isLootDropOpen } from '~/features/loot/composables/useLootDrops';

const { isOn } = useSuggestions();

const HIDE_AFTER_MS = 30_000;
/** A pergunta que esperou demais (modo foco, por exemplo) já perdeu o sentido. */
const STALE_MS = 10 * 60_000;

const { prompt, answer, dismiss } = useEffortPrompt();
/** A tela do butim cobre tudo: a pergunta espera ela fechar. */
const visible = computed(() => !!prompt.value && !isLootDropOpen.value && isOn('effort-question'));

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
  () => (visible.value ? prompt.value?.taskId : null),
  (id) => {
    if (id && Date.now() - prompt.value!.at > STALE_MS) return dismiss();
    start();
  },
  { immediate: true },
);
onBeforeUnmount(stop);
</script>

<style scoped>
.effort {
  position: fixed;
  left: 50%;
  /* no celular, acima da barra de baixo */
  bottom: calc(var(--phone-bar, 0px) + 18px);
  z-index: 965;
  width: min(430px, calc(100vw - 32px));
  box-sizing: border-box;
  padding: 12px 14px;
  transform: translateX(-50%);
  color: #35190a;
  background: radial-gradient(ellipse at top left, #f7dfae 0%, #e7c582 100%);
  border: 2.5px solid #6a4520;
  border-radius: 12px;
  box-shadow: 0 12px 30px rgba(10, 4, 0, 0.45);
}

.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.title {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.95rem;
}

.close {
  flex: 0 0 auto;
  width: 2rem;
  height: 2rem;
  margin: -6px -6px 0 0;
  font: inherit;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 7px;
  cursor: pointer;
}

.task {
  margin: 2px 0 8px;
  overflow: hidden;
  font-size: 0.85rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.scale {
  display: grid;
  grid-template-columns: repeat(10, 1fr);
  gap: 4px;
}

.step {
  min-width: 0;
  min-height: 2.4rem;
  padding: 0;
  font: inherit;
  font-size: 0.95rem;
  font-weight: 700;
  color: #35190a;
  background: rgba(255, 248, 228, 0.6);
  border: 1px solid rgba(106, 69, 32, 0.55);
  border-radius: 7px;
  cursor: pointer;
}

.step:hover {
  background: #f3d27a;
}

.step:focus-visible,
.close:focus-visible {
  outline: 2px solid #6a4520;
  outline-offset: 1px;
}

.ends {
  display: flex;
  justify-content: space-between;
  margin: 4px 0 0;
  font-size: 0.75rem;
  color: #5a3510;
}

@media (max-width: 480px) {
  .scale {
    grid-template-columns: repeat(5, 1fr);
  }
}
</style>
