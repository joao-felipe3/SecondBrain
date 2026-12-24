<!--
  A Oficina do Alquimista, no computador: o título na placa, as visões na viga da moldura e o conteúdo escrito na
  lousa. Só a lousa rola.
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
    <div ref="slate" class="slate"><slot /></div>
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

const tab = defineModel<EvolutionTab>({ required: true });
const slate = ref<HTMLElement | null>(null);
// cada visão começa do alto da lousa
watch(tab, () => {
  if (slate.value) slate.value.scrollTop = 0;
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
  /* numa janela muito larga o pé da moldura passa da tela, mas o fim da lista não */
  height: min(329 * var(--u), 100dvh - var(--slate-y) - 8px);
  overflow: hidden auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: #7d7880 transparent;
}

/* na lousa os painéis perdem a pedra e o ferro: um risco de giz separa as perguntas */
.slate :deep(.evo-panel) {
  margin-top: -10px;
  padding: 22px 0 14px;
  border: 0;
  border-top: 2px solid #efe6d21f;
  border-radius: 0;
  background: none;
  box-shadow: none;
}

.slate :deep(.evo-panel)::before,
.slate :deep(.evo-panel)::after {
  content: none;
}
</style>
