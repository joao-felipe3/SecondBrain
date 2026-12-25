<!--
  A Oficina do Alquimista, no computador: o título na placa, as visões na viga de cima da moldura e o conteúdo
  escrito na lousa. Nada rola: o que não cabe vai para outra página, e a viga de baixo tem o período e os
  botões de virar.
-->
<template>
  <div class="stage">
    <img
      class="bg"
      :src="EVOLUTION_BG_URL"
      alt="Oficina do Alquimista da Guilda"
      decoding="async"
      draggable="false"
    />
    <SceneFlames :flames="EVOLUTION_FLAMES" :image="EVOLUTION_IMAGE" />
    <h1 class="sign">Evolução</h1>
    <EvolutionSwitch v-model="tab" title class="tabs" label="Visão" :options="EVOLUTION_TABS" />
    <div ref="slate" class="slate" :style="{ '--page': page }" @focusin="follow" @wheel="roll">
      <slot />
    </div>
    <div class="foot">
      <div v-if="$slots.controls" class="controls"><slot name="controls" /></div>
      <div v-if="count > 1" class="pager" role="group" aria-label="Páginas da lousa">
        <button type="button" aria-label="Página anterior" :disabled="!page" @click="turn(-1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4L7 12L15 20" /></svg>
        </button>
        <span role="status">Página {{ page + 1 }} de {{ count }}</span>
        <button
          type="button"
          aria-label="Próxima página"
          :disabled="page === count - 1"
          @click="turn(1)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4L17 12L9 20" /></svg>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import SceneFlames from '~/components/scene/SceneFlames.vue';
import EvolutionSwitch from '~/features/evolution/components/EvolutionSwitch.vue';
import { EVOLUTION_TABS, type EvolutionTab } from '~/features/evolution/composables/useEvolution';
import {
  EVOLUTION_BG_URL,
  EVOLUTION_FLAMES,
  EVOLUTION_IMAGE,
} from '~/features/evolution/composables/useEvolutionScene';
import { useSlatePages } from '~/features/evolution/composables/useSlatePages';

const tab = defineModel<EvolutionTab>({ required: true });
const slate = ref<HTMLElement | null>(null);
const { page, count, turn, follow, roll } = useSlatePages(slate);
watch(tab, () => {
  page.value = 0;
});
</script>

<style scoped>
/*
 * A arte tem 1344 x 756 unidades de --u e só cobre a janela, para a sala aparecer inteira. Numa janela pequena ela
 * cresce até --u valer 1,42px (lousa de ~810 px), desde que as --span unidades a partir da linha --from (da placa ao
 * pé da moldura) caibam abaixo de --top.
 */
.stage {
  --from: 96; /* o alto da placa */
  --span: 479; /* da placa ao pé da moldura */
  --top: 74px; /* abaixo da barra das salas */
  --u: max(
    min(1.42px, (100dvh - var(--top) - 14px) / var(--span), (100vw - 40px) / 640),
    100vw / 1344,
    100dvh / 756
  );
  /* a folga que sobra fica um terço acima da placa; o chão e o teto nunca deixam vão */
  --free: max(0px, 100dvh - var(--top) - 14px - var(--span) * var(--u));
  --y: clamp(100dvh - 756 * var(--u), var(--top) + var(--free) * 0.35 - var(--from) * var(--u), 0px);
  position: absolute;
  top: var(--y);
  left: calc(50% - 672 * var(--u));
  width: calc(1344 * var(--u));
  height: calc(756 * var(--u));
}

/* a placa cabe ao lado da barra das salas */
@media (min-width: 1700px) {
  .stage {
    --top: 12px;
  }
}

/* janela baixa: a placa sobe para fora, e a lousa fica com a altura dela */
@media (max-height: 819px) {
  .stage {
    --from: 177;
    --span: 398;
    --top: 66px;
  }

  .sign {
    opacity: 0;
  }
}

.bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  user-select: none;
}

.sign {
  position: absolute;
  top: calc(97 * var(--u));
  left: calc(531 * var(--u));
  display: grid;
  place-items: center;
  width: calc(281 * var(--u));
  height: calc(56 * var(--u));
  color: #ffe9bd;
  font: 400 calc(33 * var(--u)) / 1 var(--font-guild-title);
  text-shadow:
    0 2px 5px #2a0f05,
    0 0 1px #2a0f05;
}

.stage .tabs {
  position: absolute;
  top: calc(179.5 * var(--u));
  left: calc(411 * var(--u));
  display: flex;
  gap: 6px;
  width: calc(523 * var(--u));
  height: calc(26 * var(--u));
  overflow: visible;
  border: 0;
  background: none;
}

.tabs :deep(button) {
  flex: 1;
  min-height: 0;
  padding: 0 6px;
  border-radius: 5px;
  color: #ffe9bd;
  font-size: calc(13.5 * var(--u));
  text-shadow:
    0 1px 3px #2a0f05,
    0 0 2px #2a0f05;
}

.tabs :deep(button:hover) {
  color: #fff;
}

.tabs :deep(button[aria-pressed='true']) {
  background: #1f191d;
  color: #ffe19a;
  font-weight: 400;
  box-shadow:
    inset 0 0 0 1px #0a0709,
    0 1px 0 #ffb46a66;
}

.slate {
  --slate-y: calc(var(--y) + 210 * var(--u));
  position: absolute;
  top: calc(210 * var(--u));
  left: calc(387 * var(--u));
  width: calc(571 * var(--u));
  /* numa janela muito larga o pé da moldura passa da tela, mas as páginas e os botões delas não */
  height: min(329 * var(--u), 100dvh - var(--slate-y) - 25 * var(--u) - 12px);
  display: flex;
  flex-direction: column;
  /* `clip`, e não `hidden`: nem o foco do teclado desloca a lousa por conta própria */
  overflow: clip;
}

/* duas colunas por página; a página seguinte fica à direita, fora da lousa */
.slate :deep(main) {
  flex: 1;
  min-height: 0;
  margin: 14px 26px 8px;
  columns: 2;
  /* mais do que as duas margens: o risco entre as páginas não aparece */
  column-gap: 56px;
  column-rule: 2px solid #efe6d21f;
  column-fill: auto;
  translate: calc(var(--page) * (-100% - 56px));
  transition: translate 0.35s ease;
}

.slate :deep(:is(.evo-panel, li, svg, table, .gems, .figures, .numbers, .actions, .evo-switch, label)) {
  break-inside: avoid;
}

/* mais enxuto do que no celular: cada pergunta cabe numa coluna */
.slate :deep(h2) {
  font-size: 1.35rem;
}

.slate :deep(.evo-line) {
  margin: 2px 0 10px;
}

.slate :deep(.evo-panel .switch) {
  margin: 8px 0 10px;
}

.slate :deep(:is(.btn, .link)) {
  min-height: 40px;
}

.slate :deep(.chip) {
  min-height: 34px;
  padding: 0 0.6rem;
  font-size: 0.875rem;
}

.slate :deep(.gems .cell) {
  height: 30px;
}

.slate :deep(details) {
  margin-top: 2px;
}

.slate :deep(:is(h2, h4, .evo-line, .evo-switch, .day > .hint)) {
  break-after: avoid;
}

@media (prefers-reduced-motion: reduce) {
  .slate :deep(main) {
    transition: none;
  }
}

/* a viga de baixo */
.foot {
  position: absolute;
  top: min(543.5 * var(--u), 100dvh - var(--y) - 25 * var(--u) - 4px);
  left: calc(411 * var(--u));
  display: flex;
  gap: 12px;
  align-items: center;
  width: calc(523 * var(--u));
  height: calc(25 * var(--u));
  color: #ffe9bd;
  text-shadow:
    0 1px 3px #2a0f05,
    0 0 2px #2a0f05;
}

.controls,
.pager {
  display: flex;
  gap: 10px;
  align-items: center;
  height: 100%;
}

.controls :deep(.evo-switch) {
  height: calc(100% - 4px);
  border-radius: 6px;
}

.controls :deep(button) {
  min-height: 0;
  padding: 0 11px;
  font-size: 0.875rem;
  text-shadow: none;
}

.controls > :deep(span:not(.evo-switch)) {
  max-width: 12em;
  font-size: 0.78rem;
  line-height: 1.2;
}

/* janela baixa: os botões do canto da tela cobririam o período; ele sobe para o lado da barra das salas */
@media (max-height: 819px) {
  .controls {
    position: fixed;
    top: 20px;
    right: max(16px, min(50vw - 318 * var(--u), 100vw - 1010px));
    height: 38px;
  }
}

.pager {
  gap: 4px;
  margin-left: auto;
  font: 400 calc(12.5 * var(--u)) / 1 var(--font-guild-title);
  white-space: nowrap;
}

.pager button {
  display: grid;
  place-items: center;
  width: 48px;
  height: 100%;
  border-radius: 5px;
}

.pager svg {
  width: calc(12 * var(--u));
  fill: none;
  stroke: currentcolor;
  stroke-width: 3.2;
  stroke-linecap: round;
  stroke-linejoin: round;
  filter: drop-shadow(0 1px 2px #2a0f05);
}

.pager button:hover:enabled {
  color: #fff;
}

.pager button:disabled {
  opacity: 0.35;
}

.pager button:focus-visible {
  outline: 3px solid #ffe19a;
  outline-offset: -3px;
}

/* na lousa os painéis perdem a pedra e o ferro */
.slate :deep(.evo-panel) {
  /* margem, e não padding: ela some quando a coluna acaba */
  margin-bottom: 24px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: none;
  box-shadow: none;
}

.slate :deep(.evo-panel)::before,
.slate :deep(.evo-panel)::after {
  content: none;
}
</style>
