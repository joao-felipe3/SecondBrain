<template>
  <div class="vfe-overlay vfe-box" role="dialog" aria-modal="true" aria-label="Foco visual pré-sessão">
    <div class="vfe-nebula" :class="`phase-${haloPhase}`" aria-hidden="true" />

    <header class="vfe-header">
      <h3 class="vfe-title">Foco Visual &amp; Respiração</h3>
      <p class="vfe-hint">Fixe o olhar na brasa central e acompanhe o ritmo da respiração.</p>
    </header>

    <div class="vfe-arena">
      <svg class="vfe-ring-svg" viewBox="0 0 280 280" aria-hidden="true">
        <defs>
          <linearGradient id="vfeGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fff4c2" />
            <stop offset="50%" stop-color="#ffd66b" />
            <stop offset="100%" stop-color="#d97706" />
          </linearGradient>
        </defs>
        <circle class="vfe-ring-track" cx="140" cy="140" r="126" />
        <circle
          class="vfe-ring-progress"
          cx="140"
          cy="140"
          r="126"
          stroke="url(#vfeGoldGrad)"
          :stroke-dasharray="CIRCUMFERENCE"
          :stroke-dashoffset="dashOffset"
        />
      </svg>

      <!-- Astrolábio / mandala giratória que floresce na inspiração -->
      <svg
        class="vfe-mandala-svg"
        :class="`phase-${haloPhase}`"
        viewBox="0 0 280 280"
        aria-hidden="true"
      >
        <g class="vfe-orbit-cw">
          <circle class="vfe-arcane-dash" cx="140" cy="140" r="112" />
          <polygon
            class="vfe-arcane-poly"
            points="140,34 215,65 246,140 215,215 140,246 65,215 34,140 65,65"
          />
        </g>
        <g class="vfe-orbit-ccw">
          <polygon
            class="vfe-arcane-star"
            points="140,46 164,116 234,140 164,164 140,234 116,164 46,140 116,116"
          />
          <circle class="vfe-arcane-inner" cx="140" cy="140" r="78" />
        </g>
      </svg>

      <span class="vfe-halo-outer" :class="`phase-${haloPhase}`" aria-hidden="true" />
      <span class="vfe-halo-inner" :class="`phase-${haloPhase}`" aria-hidden="true" />

      <!-- Centelhas orbitais -->
      <div class="vfe-motes" :class="`phase-${haloPhase}`" aria-hidden="true">
        <span v-for="n in 8" :key="n" class="vfe-mote" :style="`--i: ${n}`" />
      </div>

      <span class="vfe-dot-flare" :class="`phase-${haloPhase}`" aria-hidden="true" />
      <span class="vfe-dot" aria-hidden="true" />
    </div>

    <div class="vfe-breath" role="status" aria-live="polite">
      <p class="vfe-breath-label">{{ breathLabel }}</p>
      <p class="vfe-breath-sub">Fase: {{ phaseSecondsLeft }}s · Restam {{ remaining }}s</p>
      <div class="vfe-cadence" aria-hidden="true">
        <span class="vfe-cadence-pill" :class="{ 'is-active': breathPhase === 'inhale' }"
          >Inspire 4s</span
        >
        <span class="vfe-cadence-pill" :class="{ 'is-active': breathPhase === 'hold' }">Segure 2s</span>
        <span class="vfe-cadence-pill" :class="{ 'is-active': breathPhase === 'exhale' }"
          >Expire 6s</span
        >
      </div>
    </div>

    <div class="vfe-actions">
      <button type="button" class="vfe-btn" @click="onSkip">Pular (Esc)</button>
      <button type="button" class="vfe-btn--ghost" @click="togglePause">
        {{ running ? 'Pausar' : 'Retomar' }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = withDefaults(
  defineProps<{
    durationSeconds?: number;
    autoStart?: boolean;
  }>(),
  {
    durationSeconds: 45,
    autoStart: true,
  },
);

const emit = defineEmits<{
  done: [];
  skip: [];
}>();

const CIRCUMFERENCE = 2 * Math.PI * 126;
const elapsed = ref(0);
const running = ref(false);
const haloPhase = ref<'rest' | 'inhale' | 'hold' | 'exhale'>('rest');
let intervalHandle: ReturnType<typeof setInterval> | null = null;
let startAnimTimer: ReturnType<typeof setTimeout> | null = null;

const remaining = computed(() => Math.max(0, props.durationSeconds - elapsed.value));
const dashOffset = computed(
  () => CIRCUMFERENCE * (1 - elapsed.value / Math.max(1, props.durationSeconds)),
);

const cycleSecond = computed(() => elapsed.value % 12);
const breathPhase = computed<'inhale' | 'hold' | 'exhale'>(() => {
  if (cycleSecond.value < 4) return 'inhale';
  if (cycleSecond.value < 6) return 'hold';
  return 'exhale';
});
const breathLabel = computed(() => {
  if (breathPhase.value === 'inhale') return 'Inspire pelo nariz…';
  if (breathPhase.value === 'hold') return 'Segure suavemente…';
  return 'Expire devagar…';
});
const phaseSecondsLeft = computed(() => {
  if (breathPhase.value === 'inhale') return 4 - cycleSecond.value;
  if (breathPhase.value === 'hold') return 6 - cycleSecond.value;
  return 12 - cycleSecond.value;
});

watch(breathPhase, (next) => {
  if (running.value) haloPhase.value = next;
});

function stopTimer() {
  if (intervalHandle !== null) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
  if (startAnimTimer !== null) {
    clearTimeout(startAnimTimer);
    startAnimTimer = null;
  }
  running.value = false;
}

function start() {
  if (running.value) return;
  running.value = true;
  startAnimTimer = setTimeout(() => {
    haloPhase.value = breathPhase.value;
  }, 30);
  intervalHandle = setInterval(() => {
    elapsed.value += 1;
    if (elapsed.value >= props.durationSeconds) {
      stopTimer();
      emit('done');
    }
  }, 1000);
}

function togglePause() {
  if (running.value) {
    stopTimer();
  } else {
    start();
  }
}

function onSkip() {
  stopTimer();
  emit('skip');
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    onSkip();
  }
}

onMounted(() => {
  if (typeof window !== 'undefined') window.addEventListener('keydown', onKeyDown, true);
  if (props.autoStart) start();
});

onBeforeUnmount(() => {
  stopTimer();
  if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeyDown, true);
});
</script>

<style scoped src="./VisualFocusExercise.css"></style>
