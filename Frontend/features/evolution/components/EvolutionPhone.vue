<!-- A Evolução no celular: a oficina em cima, as visões em medalhões e os painéis na página, que rola inteira. -->
<template>
  <div class="evo-page">
    <PhoneEvolutionStage />
    <EvolutionSwitch v-model="tab" class="tabs" label="Visão" :options="EVOLUTION_TABS">
      <template #icon="{ value }">
        <span class="med" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path :d="ICONS[value]" /></svg>
        </span>
      </template>
    </EvolutionSwitch>
    <div v-if="$slots.controls" class="controls"><slot name="controls" /></div>
    <slot />
  </div>
</template>

<script setup lang="ts">
import EvolutionSwitch from '~/features/evolution/components/EvolutionSwitch.vue';
import PhoneEvolutionStage from '~/features/evolution/components/PhoneEvolutionStage.vue';
import { EVOLUTION_TABS, type EvolutionTab } from '~/features/evolution/composables/useEvolution';

const tab = defineModel<EvolutionTab>({ required: true });

const ICONS: Record<EvolutionTab, string> = {
  time: 'M7 3h10M7 21h10M8 3c0 5 8 6 8 9s-8 4-8 9M16 3c0 5-8 6-8 9s8 4 8 9',
  month: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  focus: 'M12 3a9 9 0 1 0 .1 0M12 8a4 4 0 1 0 .1 0M12 11.5v1',
  tasks: 'M6 4h12v17H6zM9 4V3h6v1M9 11l2 2 4-4M9 17h6',
  rhythm: 'M3 13h4l3-7 4 12 3-8 1 3h3',
  me: 'M12 4a4 4 0 1 0 .1 0M5 21c0-5 3-7 7-7s7 2 7 7',
  log: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM9 9h6M9 13h6',
};
</script>

<style scoped>
.evo-page {
  height: 100%;
  overflow: hidden auto;
  background:
    radial-gradient(ellipse at 50% 50%, transparent 46%, rgba(8, 3, 1, 0.54) 100%) fixed,
    linear-gradient(rgba(36, 17, 7, 0.54), rgba(20, 9, 4, 0.68)) local,
    url(/imagens/phone/plank.webp) local 0 0 / 340px auto,
    #1c110b;
}

/* as sete visões numa bandeja de carvalho, um medalhão para cada */
.tabs {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: repeat(7, auto);
  justify-content: space-between;
  overflow: visible;
  margin: -30px 6px 0;
  padding: 7px 3px 6px;
  border: 2px solid #c99748;
  border-radius: 14px;
  background:
    linear-gradient(180deg, rgba(64, 34, 15, 0.86), rgba(28, 13, 5, 0.95)),
    url(/imagens/phone/plank.webp) center / 280px auto;
  box-shadow:
    inset 0 0 0 1px #2a1206,
    inset 0 0 0 2px rgba(201, 151, 72, 0.33),
    0 8px 14px rgba(0, 0, 0, 0.62);
}

.tabs :deep(button) {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 5px;
  min-width: 44px;
  min-height: 66px;
  padding: 2px 0 0;
  border: 0;
  background: none;
  color: #d9c29a;
  font: 600 0.64rem/1.1 var(--font-guild-body);
}

.med {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border: 1.5px solid #8a6330;
  border-radius: 50%;
  outline: 1px dashed rgba(201, 151, 72, 0.42);
  outline-offset: 2px;
  background: radial-gradient(circle at 50% 30%, #5a3418, #24120a);
  box-shadow:
    inset 0 1px 0 rgba(255, 233, 184, 0.2),
    0 2px 4px rgba(0, 0, 0, 0.5);
}

.med svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: #e7c98d;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.tabs :deep(button[aria-pressed='true']) {
  background: none;
  box-shadow: none;
  color: #ffe9b0;
}

.tabs :deep(button[aria-pressed='true'] .med) {
  border-color: #fff0c4;
  background: radial-gradient(circle at 50% 30%, #f4cd78, #a86c20);
  box-shadow:
    0 0 12px rgba(255, 196, 90, 0.55),
    inset 0 1px 0 rgba(255, 255, 255, 0.5);
}

.tabs :deep(button[aria-pressed='true'] .med svg) {
  stroke: #2e1606;
}

/* losango de latão sob a visão aberta */
.tabs :deep(button[aria-pressed='true'])::after {
  content: '';
  position: absolute;
  bottom: -5px;
  left: 50%;
  width: 8px;
  height: 8px;
  background: #f4cd78;
  box-shadow: 0 0 8px #ffc45a;
  rotate: 45deg;
  translate: -50%;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px 12px;
  padding: 14px 12px 0;
  color: #e8d2ab;
  font-size: 0.8rem;
  text-align: center;
}

.controls > :deep(span:not(.evo-switch)) {
  flex-basis: 100%;
}

/* os botões de período como pastilhas */
.controls :deep(.evo-switch) {
  gap: 6px;
  overflow: visible;
  border: 0;
  background: none;
  box-shadow: none;
}

.controls :deep(.evo-switch button) {
  border: 1px solid #a98248;
  border-radius: 99px;
  background: rgba(30, 15, 6, 0.75);
}

.controls :deep(.evo-switch button[aria-pressed='true']) {
  background: linear-gradient(180deg, #f4e5c3, #dfc48e);
}
</style>
