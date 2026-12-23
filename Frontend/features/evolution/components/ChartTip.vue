<!-- A dica dos gráficos: em cima da marca, ou embaixo quando não cabe. -->
<template>
  <div v-if="anchor" ref="box" class="chart-tip" role="tooltip" :style="place">{{ text }}</div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useChartTip } from '~/features/evolution/composables/useChartTip';

const { text, anchor, hide } = useChartTip();
const box = ref<HTMLElement | null>(null);
const place = ref({ left: '0px', top: '0px' });

watch(
  [anchor, text],
  () => {
    if (!anchor.value || !box.value) return;
    const mark = anchor.value.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = box.value;
    const left = Math.min(window.innerWidth - width - 8, mark.left + mark.width / 2 - width / 2);
    const above = mark.top - height - 8;
    place.value = {
      left: `${Math.max(8, left)}px`,
      top: `${above > 0 ? above : mark.bottom + 8}px`,
    };
  },
  { flush: 'post' },
);

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') hide();
};
onMounted(() => {
  window.addEventListener('scroll', hide, { capture: true, passive: true });
  document.addEventListener('keydown', onKeydown);
});
onBeforeUnmount(() => {
  hide();
  window.removeEventListener('scroll', hide, { capture: true });
  document.removeEventListener('keydown', onKeydown);
});
</script>

<style scoped>
.chart-tip {
  position: fixed;
  z-index: 950;
  max-width: 240px;
  padding: 8px 10px;
  border-radius: 4px;
  background: #f3e4c2;
  box-shadow: 0 4px 14px #000a;
  color: #2a190d;
  font: 0.875rem/1.4 var(--font-guild-body);
  pointer-events: none;
  white-space: pre-line;
}
</style>
