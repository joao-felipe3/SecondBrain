<!-- Os passes em uma linha do quadro da Taverna: o que está correndo ou guardado. O resto abre com "Passes". -->
<template>
  <p v-if="isShown" class="pass-line">
    <span class="pass-now">{{ summary }}</span>
    <button v-if="ready" type="button" class="pass-go" :disabled="busy" @click="go">
      {{ ready.started ? 'Continuar' : 'Começar' }}
    </button>
    <button type="button" class="pass-all" @click="emit('open')">Passes</button>
  </p>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { usePasses } from '~/features/shop/composables/usePasses';
import { countdown, left } from '~/composables/utils/timeLeft';

const emit = defineEmits<{ open: [] }>();
const { lock, busy, error, start, running, runningLeft, stored, isShown, hasFree, blocker, offline } =
  usePasses();

const ready = computed(() => (blocker.value || offline.value ? null : (stored.value[0] ?? null)));
const summary = computed(() => {
  if (running.value) return `${running.value.name}: ${countdown(runningLeft.value)}`;
  // o motivo aparece na lista completa
  if (offline.value) return 'A trava está com um problema';
  const [first] = stored.value;
  if (first) return `${first.name}, ${left(first.remainingMs)}${blocker.value ? ', guardado' : ''}`;
  if (hasFree.value) return '10 min grátis hoje';
  return `Hoje: ${lock.value?.usedMinutes ?? 0} de ${lock.value?.dailyLimitMinutes ?? 0} min`;
});

async function go() {
  if (!ready.value) return;
  await start(ready.value.id);
  // a recusa do servidor aparece na lista completa
  if (error.value) emit('open');
}
</script>

<style scoped>
.pass-line {
  display: flex;
  gap: 0.6em;
  align-items: center;
  margin: 0;
  padding: 0.1em 0;
  border-block: 1px solid rgba(92, 50, 20, 0.35);
}

.pass-now {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-variant-numeric: tabular-nums;
  text-overflow: ellipsis;
  white-space: nowrap;
}

button {
  min-height: 24px;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 0.15em;
  cursor: pointer;
}

.pass-go {
  padding: 0 0.8em;
  border-radius: 5px;
  background: linear-gradient(180deg, hsl(355deg 50% 32%), hsl(355deg 55% 20%));
  color: #fff3d6;
  text-decoration: none;
}

.pass-go:disabled {
  opacity: 0.55;
}

button:focus-visible {
  outline: 2px solid #6a3412;
  outline-offset: 1px;
}
</style>
