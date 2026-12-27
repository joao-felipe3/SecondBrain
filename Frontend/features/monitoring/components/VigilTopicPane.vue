<!-- Um assunto da Torre, do tamanho da folha: o que não cabe vira página. No celular, tem o caminho de volta para a lista. -->
<template>
  <section class="topic-pane" aria-labelledby="vigil-topic-title">
    <header class="topic-line">
      <button
        v-if="isPhone"
        ref="backBtn"
        type="button"
        class="back"
        aria-label="Voltar aos assuntos da Torre"
        @click="emit('back')"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4L7 12L15 20" /></svg>
      </button>
      <h3 id="vigil-topic-title" class="section-title">{{ topic.label }}</h3>
      <SheetPager :page="page" :count="count" @turn="turn" />
    </header>
    <div
      ref="frame"
      class="sheet-window"
      :style="{ '--page': page }"
      @click="keepInView"
      @focusin="follow"
      @wheel="roll"
    >
      <div class="sheet-pages">
        <component :is="PANELS[topic.id]" class="topic-panel" />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref, type Component } from 'vue';
import SheetPager from '~/components/shared/SheetPager.vue';
import { useColumnPages } from '~/composables/ui/useColumnPages';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import type { MonitoringTopic } from '~/composables/useMonitoring';
import DopamineSourcesTab from '~/features/monitoring/components/DopamineSourcesTab.vue';
import FocusContractTab from '~/features/monitoring/components/FocusContractTab.vue';
import GuardianSchedule from '~/features/monitoring/components/GuardianSchedule.vue';
import GuardianSignals from '~/features/monitoring/components/GuardianSignals.vue';
import IfThenRulesTab from '~/features/monitoring/components/IfThenRulesTab.vue';
import SourceLockCard from '~/features/monitoring/components/SourceLockCard.vue';
import type { VigilTopic } from '~/features/monitoring/composables/useVigilTopics';

defineProps<{ topic: VigilTopic }>();
const emit = defineEmits<{ back: [] }>();

const PANELS: Record<MonitoringTopic, Component> = {
  sources: DopamineSourcesTab,
  schedule: GuardianSchedule,
  lock: SourceLockCard,
  contract: FocusContractTab,
  ifthen: IfThenRulesTab,
  signals: GuardianSignals,
};

const { isPhone } = usePhoneLayout();
const frame = ref<HTMLElement | null>(null);
const backBtn = ref<HTMLButtonElement | null>(null);
const { page, count, turn, show, follow, roll } = useColumnPages(frame);

/** O que se abre com o clique pode empurrar a linha para a página seguinte: a página vai com ela. */
async function keepInView({ target }: MouseEvent) {
  await nextTick();
  if ((target as Element).isConnected) show(target as Element);
}
onMounted(() => backBtn.value?.focus());
</script>

<style scoped src="~/assets/css/sheet-pages.css"></style>
<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped>
.topic-pane {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

/* o fechar da folha ocupa o canto direito desta linha */
.topic-line {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  height: 2.5rem;
  margin-bottom: 0.9rem;
  padding-right: 3rem;
  border-bottom: 1px solid var(--line);
}

.topic-line .section-title {
  font-size: 1.35rem;
}

.topic-panel > :deep(* + *) {
  margin-top: 0.9rem;
}

.back {
  display: grid;
  flex: none;
  place-items: center;
  width: 44px;
  height: 44px;
  margin-left: -10px;
  padding: 0;
  color: var(--ink);
  background: none;
  border: 0;
  border-radius: 50%;
}

.back:focus-visible {
  outline: 2px solid hsl(38, 80%, 32%);
  outline-offset: -4px;
}

.back svg {
  width: 1.3rem;
  fill: none;
  stroke: currentcolor;
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* a volta e o nome do assunto continuam à mão quando a folha rola */
html.is-phone .topic-line {
  position: sticky;
  top: calc(-14px - env(safe-area-inset-top, 0px));
  z-index: 1;
  justify-content: flex-start;
  height: auto;
  margin: calc(-14px - env(safe-area-inset-top, 0px)) -16px 14px;
  padding: calc(10px + env(safe-area-inset-top, 0px)) 60px 6px 16px;
  background: #f8ebcb;
}

html.is-phone .topic-panel > :deep(* + *) {
  margin-top: 1.1rem;
}
</style>
