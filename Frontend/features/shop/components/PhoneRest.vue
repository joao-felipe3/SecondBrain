<!-- Descansar, no celular: um cartão ao pé da lareira da taverna, antes do cardápio -->
<template>
  <section class="rest-card" aria-labelledby="rest-title">
    <span class="fire" aria-hidden="true">
      <img :src="FIRE_URL" alt="" />
      <i />
    </span>

    <h2 id="rest-title" ref="heading" class="rest-title" tabindex="-1">{{ title }}</h2>
    <template v-if="walking">
      <p class="rest-now">
        <b role="timer">{{ formatClock(left) }}</b>
        <span>{{ left ? 'Olhe para longe e deixe a vista abrir.' : 'Tempo cumprido.' }}</span>
      </p>
      <button v-if="left" type="button" class="rest-btn" @click="giveUp">Desistir</button>
      <button v-else type="button" class="rest-btn" @click="conclude">Terminar</button>
    </template>
    <div v-else class="rest-pair">
      <button
        v-for="r in RESTS"
        :key="r.id"
        type="button"
        class="rest-btn"
        :data-rest="r.id"
        @click="rest(r.id, $event)"
      >
        <span class="medal" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path :d="ICONS[r.id]" /></svg>
        </span>
        <span class="label">
          <span>{{ r.name }}</span>
          <small>{{ r.time }}</small>
        </span>
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { formatClock } from '~/composables/usePomodoro';
import { RESTS, useRest } from '~/features/recovery/composables/useRest';

const FIRE_URL = '/imagens/phone/tavern-fire.webp';
const ICONS: Record<string, string> = {
  sigh: 'M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7',
  walk: 'M8 3v10l-4 4v3h9l7-2v-3l-6-2V3zM4 17h9',
};

const { heading, title, walking, left, rest, giveUp, conclude } = useRest();
</script>

<style scoped>
.rest-card {
  display: grid;
  grid-template-columns: 58px minmax(0, 1fr);
  grid-template-rows: auto auto;
  align-content: center;
  align-items: center;
  gap: 6px 8px;
  padding: 8px 12px 10px;
  border: 1px solid #a98248;
  border-radius: 14px;
  background:
    linear-gradient(rgba(255, 246, 224, 0.13), rgba(122, 74, 24, 0.09)),
    url(/imagens/phone/cotton.webp) 0 0 / 420px;
  box-shadow:
    inset 0 0 0 3px #f3e3c0,
    inset 0 0 0 4px rgba(184, 146, 90, 0.53),
    0 6px 14px rgba(0, 0, 0, 0.5);
  color: #2c1b0d;
}

/* a lareira numa janela em arco; o fogo respira */
.fire {
  position: relative;
  grid-row: 1 / -1;
  width: 58px;
  height: 68px;
}

.fire img {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  object-fit: cover;
  border: 2px solid #8a5a18;
  border-radius: 29px 29px 7px 7px;
  box-shadow: 0 3px 6px rgba(0, 0, 0, 0.33);
}

.fire i {
  position: absolute;
  inset: 36% 14% 6%;
  border-radius: 50%;
  background: radial-gradient(rgba(255, 213, 106, 0.5), transparent 70%);
  mix-blend-mode: screen;
  animation: breathe 2.4s ease-in-out infinite alternate;
}

.fire::after {
  content: '';
  position: absolute;
  top: -5px;
  left: 50%;
  width: 9px;
  height: 9px;
  background: radial-gradient(circle at 35% 30%, #ffe7ad, #9a6a24 60%, #4a2c0c);
  rotate: 45deg;
  translate: -50%;
}

@keyframes breathe {
  from {
    opacity: 0.45;
  }
  to {
    opacity: 1;
  }
}

.rest-title {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin: 0;
  color: #5a2a12;
  font: 400 1.05rem/1.15 var(--font-guild-title);
  outline: 0;
}

.rest-title::before,
.rest-title::after {
  content: '';
  width: 40px;
  height: 10px;
  background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='46' height='10'%3E%3Cpath d='M2 5H32' stroke='%239a6a24' stroke-width='1.2'/%3E%3Cpath d='M39 1l4 4-4 4-4-4z' fill='%239a6a24'/%3E%3C/svg%3E")
    right center no-repeat;
}

.rest-title::after {
  transform: scaleX(-1);
}

.rest-now {
  display: flex;
  gap: 10px;
  align-items: center;
  margin: 0;
  color: #6b4f30;
  font: 400 0.82rem/1.3 var(--font-guild-body);
}

.rest-now b {
  color: #5a2a12;
  font-size: 1.5rem;
  font-variant-numeric: tabular-nums;
}

.rest-now + .rest-btn {
  grid-column: 2;
  justify-content: center;
}

.rest-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.rest-btn {
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 46px;
  padding: 5px 7px;
  border: 1px solid #a98248;
  border-radius: 99px;
  background: #fff6dc;
  box-shadow:
    inset 0 0 0 3px #f3e3c0,
    0 3px 6px rgba(0, 0, 0, 0.2);
  color: #2c1b0d;
  font: 700 0.76rem/1.2 var(--font-guild-body);
  text-align: left;
}

.medal {
  flex: none;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  outline: 1px dashed rgba(138, 90, 24, 0.47);
  outline-offset: 2px;
  background: radial-gradient(circle at 50% 30%, #fbe2a6, #c08a34);
  box-shadow:
    inset 0 0 0 2px #f6dda0,
    inset 0 0 0 3px #8a5a18;
}

.medal svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: #3a1e08;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.label {
  display: flex;
  flex-direction: column;
}

.label small {
  color: #6b4f30;
  font-size: 0.68rem;
  font-weight: 500;
}
</style>
