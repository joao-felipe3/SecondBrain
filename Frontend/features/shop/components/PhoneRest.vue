<!-- Descansar, no celular: o mesmo do cavalete da Taverna, num cartão antes da loja -->
<template>
  <section class="ph-card rest-card" aria-labelledby="rest-title">
    <h2 id="rest-title" ref="heading" class="ph-card-title" tabindex="-1">{{ title }}</h2>
    <template v-if="walking">
      <p class="ph-card-meta rest-now">
        <b role="timer">{{ formatClock(left) }}</b>
        {{ left ? 'Olhe para longe e deixe a vista abrir.' : 'Tempo cumprido.' }}
      </p>
      <button v-if="left" type="button" class="ph-btn is-wood" @click="giveUp">Desistir</button>
      <button v-else type="button" class="ph-btn" @click="conclude">Terminar</button>
    </template>
    <div v-else class="rest-pair">
      <button
        v-for="r in RESTS"
        :key="r.id"
        type="button"
        class="ph-btn"
        :data-rest="r.id"
        @click="rest(r.id, $event)"
      >
        {{ r.name }} <small>{{ r.time }}</small>
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { formatClock } from '~/composables/usePomodoro';
import { RESTS, useRest } from '~/features/recovery/composables/useRest';

const { heading, title, walking, left, rest, giveUp, conclude } = useRest();
</script>

<style scoped>
.rest-card {
  display: grid;
  gap: 8px;
  align-items: stretch;
}

.rest-card h2 {
  outline: 0;
}

.rest-now {
  display: flex;
  gap: 12px;
  align-items: center;
}

.rest-now b {
  font-size: 1.7rem;
  font-variant-numeric: tabular-nums;
}

.rest-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.rest-pair .ph-btn {
  display: grid;
  justify-items: center;
  min-height: 56px;
}
</style>
