<template>
  <!-- Passes guardados (extensão da Fase 6): o tempo só corre depois de "Começar". Serve ao quadro da Taverna e ao
       celular; sem trava nem passe, não aparece. -->
  <section v-if="lock && isShown" class="passes" aria-label="Passes">
    <p v-if="running" class="pass-running" role="timer">
      <strong>{{ running.name }}</strong> aberto por mais
      <b>{{ countdown(runningLeft) }}</b>
    </p>

    <ul v-if="stored.length" class="pass-list">
      <li v-for="pass in stored" :key="pass.id">
        <span>
          {{ pass.name }}, {{ left(pass.remainingMs) }}
          <small v-if="pass.started">vale só hoje</small>
        </span>
        <button
          type="button"
          class="pass-btn"
          :disabled="busy || Boolean(blocker)"
          :title="blocker ?? undefined"
          @click="start(pass.id)"
        >
          {{ pass.started ? 'Continuar' : 'Começar' }}
        </button>
      </li>
    </ul>
    <p v-if="stored.length && blocker && !running" class="pass-hint">{{ blocker }}</p>

    <form v-if="hasFree" class="pass-free" @submit.prevent="free">
      <select
        v-if="unlocks.length > 1"
        :value="target"
        class="pass-select"
        aria-label="Fonte do passe grátis de hoje"
        @change="chosen = ($event.target as HTMLSelectElement).value"
      >
        <option v-for="reward in unlocks" :key="reward.id" :value="reward.id">{{ reward.name }}</option>
      </select>
      <button type="submit" class="pass-btn" :disabled="busy || !target || Boolean(lock.heldBy)">
        {{ unlocks.length > 1 ? '10 min grátis' : `${unlocks[0]?.name ?? 'Fonte'}: 10 min grátis` }}
      </button>
    </form>

    <p v-if="lock.enabled && !lock.expired" class="pass-hint">
      Passes de hoje: {{ lock.usedMinutes }} de {{ lock.dailyLimitMinutes }} min.
    </p>
    <p v-if="offline" class="pass-hint" role="status">{{ offline }}</p>
    <p v-if="error" class="pass-error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { usePasses } from '~/features/shop/composables/usePasses';
import { countdown, left } from '~/composables/utils/timeLeft';

const {
  lock,
  busy,
  error,
  start,
  startFree,
  running,
  runningLeft,
  stored,
  isShown,
  unlocks,
  hasFree,
  blocker,
  offline,
} = usePasses();

const chosen = ref('');
const target = computed(
  () => unlocks.value.find((reward) => reward.id === chosen.value)?.id ?? unlocks.value[0]?.id,
);
const free = () => target.value && startFree(target.value);
</script>

<style scoped>
.passes {
  display: grid;
  gap: 0.4rem;
  padding: 0.45rem 0.6rem;
  border: 1px solid rgba(160, 110, 30, 0.55);
  border-radius: 6px;
}

.passes p {
  margin: 0;
}

.pass-list {
  display: grid;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.pass-list li,
.pass-free {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.pass-list small {
  display: block;
  opacity: 0.8;
}

.pass-running b {
  font-variant-numeric: tabular-nums;
}

.pass-hint {
  font-size: 0.85rem;
  opacity: 0.85;
}

.pass-error {
  font-weight: 700;
}

.pass-btn,
.pass-select {
  min-height: 2.2rem;
  padding: 0.35rem 0.9rem;
  border: 1px solid rgba(60, 30, 10, 0.55);
  border-radius: 6px;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-weight: 700;
}

.pass-btn {
  color: #fff3d6;
  background: linear-gradient(180deg, hsl(355, 50%, 32%), hsl(355, 55%, 20%));
  cursor: pointer;
}

.pass-btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.pass-select {
  flex: 1 1 7rem;
  min-width: 0;
  max-width: 100%;
  color: #35190a;
  background: #f6e7c4;
}

@media (max-width: 960px) {
  .pass-btn,
  .pass-select {
    min-height: 44px;
  }
}
</style>
