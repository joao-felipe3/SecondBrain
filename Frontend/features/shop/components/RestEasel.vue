<!--
  O cavalete de descanso (ADR-038, etapa 3): a lousa ao lado da lareira começa o suspiro ou a caminhada, e mostra o
  tempo que falta. Foi pintado dentro da sala (scripts/shop-scene) e recortado com a sombra.
-->
<template>
  <section class="easel" aria-labelledby="rest-title">
    <img :src="SHOP_EASEL_URL" alt="" decoding="async" draggable="false" />
    <!-- giz: o traço falha um pouco -->
    <svg width="0" height="0" aria-hidden="true">
      <filter id="rest-chalk" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="4" />
        <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 2.2" result="chalk" />
        <feComposite in="SourceGraphic" in2="chalk" operator="in" />
      </filter>
    </svg>
    <div class="slate">
      <h2 id="rest-title" ref="heading" tabindex="-1">{{ title }}</h2>
      <template v-if="walking">
        <p class="clock" role="timer">{{ formatClock(left) }}</p>
        <template v-if="left">
          <p class="tip">Olhe para longe</p>
          <button type="button" class="quiet" @click="giveUp">Desistir</button>
        </template>
        <button v-else type="button" class="quiet" @click="conclude">Terminar</button>
      </template>
      <template v-else>
        <button
          v-for="r in RESTS"
          :key="r.id"
          type="button"
          class="rest"
          :data-rest="r.id"
          @click="rest(r.id, $event)"
        >
          <span>{{ r.name }}</span> <small>{{ r.time }}</small>
        </button>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { formatClock } from '~/composables/usePomodoro';
import { RESTS, useRest } from '~/features/recovery/composables/useRest';
import { SHOP_EASEL_URL } from '~/features/shop/composables/useShopScene';

const { heading, title, walking, left, rest, giveUp, conclude } = useRest();
</script>

<style scoped>
/*
 * `--u` é um pixel da arte (1300×830). O cavalete fica entre o balcão e a lareira; numa janela muito larga os pés
 * saem da tela, mas a lousa não. `--stage-w` e `--stage-h` vêm da sala.
 */
.easel {
  --u: clamp(0.35px, calc(var(--stage-w) * 0.00023), 0.62px);
  position: absolute;
  z-index: 3;
  /* a segunda medida guarda distância dos botões do quadro da loja, numa janela pequena */
  left: max(
    calc(min(50vw + var(--stage-w) * 0.312, 100vw - 8px) - var(--u) * 1256),
    calc(50vw + var(--stage-w) * 0.09 - var(--u) * 500)
  );
  bottom: max(calc(var(--stage-h) * 0.012 - (var(--stage-h) - 100dvh) * 0.75), calc(var(--u) * -205));
  width: calc(var(--u) * 1300);
  height: calc(var(--u) * 830);
  /* a sombra e as pernas não tomam o clique do livro */
  pointer-events: none;
}

.easel img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  user-select: none;
}

/* o plano da lousa pintada: sobe para a direita e se inclina para trás */
.slate {
  position: absolute;
  top: calc(var(--u) * 100);
  left: calc(var(--u) * 720);
  display: flex;
  flex-direction: column;
  justify-content: space-evenly;
  width: calc(var(--u) * 398);
  height: calc(var(--u) * 400);
  color: #fbf3e2;
  font-family: 'IM Fell English', Georgia, serif;
  font-size: calc(var(--u) * 46);
  filter: url('#rest-chalk');
  pointer-events: auto;
  transform: matrix(1, -0.082, 0.1, 1, 0, 0);
}

h2 {
  margin: 0;
  outline: 0;
  color: #ffe2a0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.28em;
  font-weight: 700;
  line-height: 1.1;
  text-align: center;
}

button {
  border: 0;
  border-radius: 6px;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.rest {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
  padding: 0 0.1em;
}

.rest small {
  font-size: inherit;
}

.rest span,
.quiet {
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 0.2em;
}

button:hover {
  color: #ffe2a0;
}

button:focus-visible {
  outline: 2px solid #ffe2a0;
  outline-offset: -1px;
}

.clock,
.tip {
  margin: 0;
  text-align: center;
}

.clock {
  font-size: 2.4em;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.quiet {
  align-self: center;
  min-height: 32px;
  padding: 0 0.6em;
}
</style>
