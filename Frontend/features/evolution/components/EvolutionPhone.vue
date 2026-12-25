<!-- A Evolução no celular: a mesa da oficina em cima e as visões na página, que rola inteira. -->
<template>
  <div class="evo-page">
    <header class="top">
      <div class="art" aria-hidden="true">
        <img :src="EVOLUTION_DESK_URL" alt="" />
        <i class="glow" />
      </div>
      <div class="head">
        <h1>Evolução</h1>
        <p>Seu ritmo comparado só com o seu próprio passado.</p>
      </div>
      <svg class="beam" aria-hidden="true">
        <defs>
          <pattern :id="runesId" width="340" height="26" patternUnits="userSpaceOnUse">
            <g fill="none">
              <g stroke="#b98a55" stroke-width="2" opacity=".55" transform="translate(1 1.4)">
                <path v-for="(rune, i) in RUNES" :key="i" :transform="spot(i)" :d="rune" />
              </g>
              <g stroke="#160b05" stroke-width="2.6">
                <path v-for="(rune, i) in RUNES" :key="i" :transform="spot(i)" :d="rune" />
              </g>
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="26" :fill="`url(#${runesId})`" />
      </svg>
    </header>
    <EvolutionSwitch v-model="tab" title class="tabs" label="Visão" :options="EVOLUTION_TABS" />
    <div v-if="$slots.controls" class="controls"><slot name="controls" /></div>
    <slot />
  </div>
</template>

<script setup lang="ts">
import { useId } from 'vue';
import EvolutionSwitch from '~/features/evolution/components/EvolutionSwitch.vue';
import { EVOLUTION_TABS, type EvolutionTab } from '~/features/evolution/composables/useEvolution';
import { EVOLUTION_DESK_URL } from '~/features/evolution/composables/useEvolutionScene';

const tab = defineModel<EvolutionTab>({ required: true });

/** Runas entalhadas na viga: só enfeite. */
const RUNES = [
  'M-4 8V-8L4-3L-4 1L5 8',
  'M0 8V0M0 0L-5-4L0-8L5-4Z',
  'M0-8V8M0-4L5 0L0 4',
  'M5-8L-4 0L5 8',
  'M-5 8V-8M5 8V-8M-5-3L5 3',
  'M0-8V8M0-8L6-3M0-2L6 3',
  'M4-8L-3-1L4 1L-3 8',
  'M-4 8V-8L5-2V8',
  'M-5-8L5 8M5-8L-5 8',
  'M0-8V8M-5-4L0-8L5-4',
];
const runesId = useId();
const spot = (i: number) => `translate(${17 + i * 34} 13)`;
</script>

<style scoped>
.evo-page {
  height: 100%;
  overflow: hidden auto;
  background:
    linear-gradient(#170d08d9, #170d08d9) local,
    url(/imagens/phone/plank.webp) local 0 0 / 360px,
    #1c110b;
}

.top {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 260px;
  overflow: hidden;
  background: #1a1417;
}

.top::after {
  content: '';
  position: absolute;
  inset: 0 0 30px;
  background: linear-gradient(transparent 45%, #1a1417d0 66%, #1a1417 84%);
}

.art {
  position: absolute;
  inset: 0 0 auto;
}

.art img {
  display: block;
  width: 100%;
}

/* o calor fica só em volta da vela pintada */
.glow {
  position: absolute;
  top: 34%;
  left: 77.5%;
  width: 15%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(#ffd98a88, #ff9a3c33 40%, transparent 68%);
  translate: -50% -50%;
  /* sem trava de prefers-reduced-motion, como as chamas das salas */
  animation: flicker 2.7s ease-in-out infinite alternate;
}

@keyframes flicker {
  0% {
    opacity: 0.55;
    scale: 0.92;
  }
  35% {
    opacity: 0.95;
    scale: 1.04;
  }
  60% {
    opacity: 0.7;
    scale: 0.97;
  }
  100% {
    opacity: 1;
    scale: 1.08;
  }
}

.head {
  position: relative;
  z-index: 1;
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 6px;
  padding: 0 14px 14px;
}

h1 {
  color: #ffe9bd;
  font: 400 2.75rem/1.05 var(--font-guild-title);
  text-shadow: 0 2px 8px #000;
}

.head p {
  max-width: 22em;
  color: #eadfce;
  text-shadow: 0 1px 5px #000;
}

.beam {
  position: relative;
  z-index: 1;
  flex: none;
  box-sizing: border-box;
  display: block;
  width: 100%;
  height: 30px;
  border-block: 2px solid #140b06;
  background:
    linear-gradient(#0000004d, #0000 30% 70%, #0008),
    url(/imagens/phone/plank.webp) 0 40% / 300px;
}

/* sete visões não cabem numa linha só */
.tabs {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  margin: 16px 14px 0;
}

.tabs :deep(button) {
  padding: 0 2px;
  font-size: 1.05rem;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  align-items: center;
  padding: 10px 14px 0;
  color: #e6d6b8;
  font-size: 0.875rem;
}

/* celular deitado */
@media (max-height: 500px) {
  .top {
    height: 170px;
  }

  .art {
    top: -40%;
  }

  .head p {
    max-width: none;
  }
}
</style>
