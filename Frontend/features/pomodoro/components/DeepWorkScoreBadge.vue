<template>
  <div v-if="enabled" class="dw-badge" :class="{ 'is-goal': reachedFourHours }" role="status">
    <div class="dw-row">
      <span class="dw-title">Deep Work hoje</span>
      <strong class="dw-value">{{ formattedToday }} / 4h</strong>
    </div>
    <div class="dw-track" aria-hidden="true">
      <span class="dw-fill" :style="{ width: `${percent}%` }" />
    </div>
    <p v-if="reachedFourHours" class="dw-gentle">
      Meta diária de 4h atingida. Bom momento para consolidar ou descansar.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    minutesToday: number;
    targetMinutes?: number;
    reachedFourHours?: boolean;
    enabled?: boolean;
  }>(),
  {
    targetMinutes: 240,
    reachedFourHours: false,
    enabled: true,
  },
);

const percent = computed(() =>
  Math.min(100, Math.round((Math.max(0, props.minutesToday) / Math.max(1, props.targetMinutes)) * 100)),
);

const formattedToday = computed(() => {
  const mins = Math.max(0, Math.round(props.minutesToday));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}min`;
  return m === 0 ? `${h}h` : `${h}h ${m}min`;
});
</script>

<style scoped>
.dw-badge {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.4rem 0.6rem;
  border-radius: 8px;
  border: 1px solid rgba(139, 69, 19, 0.25);
  background: rgba(139, 69, 19, 0.08);
  color: #3a1d0a;
  font-size: 0.78rem;
}
.dw-badge.is-goal {
  border-color: rgba(46, 125, 50, 0.45);
  background: rgba(46, 125, 50, 0.08);
}
.dw-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.dw-title {
  color: #5c3a1e;
  font-weight: 600;
}
.dw-value {
  color: #7c3512;
}
.dw-track {
  height: 5px;
  border-radius: 999px;
  background: rgba(92, 58, 30, 0.16);
  overflow: hidden;
}
.dw-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #a0522d, #c6842c);
  transition: width 0.25s ease;
}
.dw-gentle {
  margin: 0.15rem 0 0;
  font-size: 0.72rem;
  color: #2e6b34;
}
</style>
