<!-- Descansar, no celular: placa de carvalho entalhado com cantoneiras de latão antes da loja -->
<template>
  <section class="ph-card rest-card" aria-labelledby="rest-title">
    <PhoneHallFiligree kind="book-corner" class="rest-corner is-tl" />
    <PhoneHallFiligree kind="book-corner" class="rest-corner is-tr" />
    <PhoneHallFiligree kind="book-corner" class="rest-corner is-bl" />
    <PhoneHallFiligree kind="book-corner" class="rest-corner is-br" />

    <h2 id="rest-title" ref="heading" class="rest-title" tabindex="-1">{{ title }}</h2>
    <template v-if="walking">
      <p class="rest-now">
        <b role="timer">{{ formatClock(left) }}</b>
        <span>{{ left ? 'Olhe para longe e deixe a vista abrir.' : 'Tempo cumprido.' }}</span>
      </p>
      <button v-if="left" type="button" class="ph-btn is-wood rest-btn" @click="giveUp">Desistir</button>
      <button v-else type="button" class="ph-btn rest-btn" @click="conclude">Terminar</button>
    </template>
    <div v-else class="rest-pair">
      <button
        v-for="r in RESTS"
        :key="r.id"
        type="button"
        class="ph-btn is-wood rest-btn"
        :data-rest="r.id"
        @click="rest(r.id, $event)"
      >
        <span>{{ r.name }}</span>
        <small>{{ r.time }}</small>
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import PhoneHallFiligree from '~/features/hall/components/PhoneHallFiligree.vue';
import { formatClock } from '~/composables/usePomodoro';
import { RESTS, useRest } from '~/features/recovery/composables/useRest';

const { heading, title, walking, left, rest, giveUp, conclude } = useRest();
</script>

<style scoped>
.rest-card {
  position: relative;
  display: grid;
  gap: 10px;
  align-items: stretch;
  padding: 16px 15px 15px;
  overflow: hidden;
  border: 2px solid #a87c3e;
  border-radius: 9px;
  background:
    radial-gradient(ellipse at 50% 0%, rgba(255, 206, 118, 0.14), transparent 64%),
    linear-gradient(180deg, rgba(64, 34, 15, 0.8) 0%, rgba(28, 13, 5, 0.92) 100%),
    url(/imagens/phone/plank.webp) center / 280px auto;
  box-shadow:
    inset 0 1px 0 rgba(255, 232, 184, 0.24),
    0 4px 0 #180a03,
    0 10px 20px rgba(0, 0, 0, 0.5);
  color: #f6e4bc;
}

.rest-corner {
  position: absolute;
  z-index: 1;
  width: 18px;
  height: 18px;
  pointer-events: none;
}

.rest-corner.is-tl {
  top: 2px;
  left: 2px;
}
.rest-corner.is-tr {
  top: 2px;
  right: 2px;
  transform: scaleX(-1);
}
.rest-corner.is-bl {
  bottom: 2px;
  left: 2px;
  transform: scaleY(-1);
}
.rest-corner.is-br {
  right: 2px;
  bottom: 2px;
  transform: scale(-1);
}

.rest-title {
  position: relative;
  z-index: 1;
  margin: 0;
  color: #ffe8b6;
  font: 400 1.08rem/1.15 var(--font-guild-title);
  letter-spacing: 0.02em;
  text-align: center;
  text-shadow: 0 2px 4px rgba(10, 4, 1, 0.9);
  outline: 0;
}

.rest-now {
  position: relative;
  z-index: 1;
  display: flex;
  gap: 12px;
  align-items: center;
  margin: 0;
  color: #e8cfa4;
  font: 400 0.9rem/1.35 var(--font-guild-body);
}

.rest-now b {
  color: #ffe8b6;
  font-size: 1.65rem;
  font-variant-numeric: tabular-nums;
}

.rest-pair {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.rest-btn {
  position: relative;
  display: grid;
  justify-items: center;
  min-height: 54px;
  padding: 7px 10px;
}

.rest-btn::after {
  content: '';
  position: absolute;
  inset: 2.5px;
  border: 1px solid rgba(232, 188, 108, 0.3);
  border-radius: 5px;
  pointer-events: none;
}

.rest-btn small {
  color: #f3d28e;
  font-size: 0.78rem;
  font-weight: 500;
}
</style>
