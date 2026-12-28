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
    radial-gradient(ellipse 92% 30% at 50% 0%, rgba(255, 190, 90, 0.16), transparent 66%) local,
    radial-gradient(ellipse at 50% 50%, transparent 46%, rgba(8, 3, 1, 0.54) 100%) fixed,
    linear-gradient(rgba(36, 17, 7, 0.54), rgba(20, 9, 4, 0.68)) local,
    url(/imagens/phone/plank.webp) local 0 0 / 340px auto,
    #1c110b;
}

.top {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 238px;
  overflow: hidden;
  background: #1a120d;
}

.top::after {
  content: '';
  position: absolute;
  inset: 0 0 28px;
  background: linear-gradient(transparent 52%, rgba(24, 13, 6, 0.56) 74%, rgba(20, 10, 4, 0.88) 96%);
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
  height: 28px;
  border-top: 1.5px solid #c99748;
  border-bottom: 2px solid #120804;
  background:
    linear-gradient(180deg, rgba(255, 224, 166, 0.16) 0%, transparent 28%, rgba(0, 0, 0, 0.45) 100%),
    url(/imagens/phone/plank.webp) 0 40% / 300px;
  box-shadow:
    inset 0 1px 0 rgba(255, 232, 185, 0.24),
    0 5px 12px rgba(0, 0, 0, 0.56);
}

/* sete visões em bandeja de carvalho entalhado com brilho âmbar na aba ativa */
.tabs {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 5px;
  margin: 14px 12px 0;
  padding: 5px;
  border: 1.5px solid rgba(196, 148, 72, 0.52);
  border-radius: 10px;
  background:
    linear-gradient(180deg, rgba(255, 224, 168, 0.08) 0%, transparent 32%),
    linear-gradient(180deg, rgba(64, 34, 15, 0.8) 0%, rgba(28, 13, 5, 0.92) 100%),
    url(/imagens/phone/plank.webp) center / 280px auto;
  box-shadow:
    inset 0 1px 0 rgba(255, 234, 188, 0.16),
    0 4px 12px rgba(0, 0, 0, 0.44);
}

.tabs :deep(button) {
  min-height: 44px;
  padding: 0 2px;
  border: 1px solid rgba(192, 144, 72, 0.2);
  border-radius: 7px;
  color: #e4cca2;
  font-size: 0.98rem;
  transition:
    background 0.14s ease,
    border-color 0.14s ease,
    color 0.14s ease;
}

.tabs :deep(button[aria-pressed='true']) {
  border-color: #f4ca72;
  background:
    radial-gradient(ellipse at 50% 0%, rgba(255, 236, 168, 0.36), transparent 68%),
    linear-gradient(180deg, #be802c 0%, #804912 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 248, 214, 0.56),
    0 2px 6px rgba(0, 0, 0, 0.4);
  color: #fff8e6;
  text-shadow: 0 1px 2px rgba(24, 10, 2, 0.68);
}

.controls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: center;
  padding: 10px 12px 2px;
  color: #e8d2ab;
  font-size: 0.84rem;
}

/* a data fica sempre na linha dela: o lugar já existe antes de o texto chegar */
.controls > :deep(span) {
  flex-basis: 100%;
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
