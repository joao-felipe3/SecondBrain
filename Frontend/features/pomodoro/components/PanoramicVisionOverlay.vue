<template>
  <div
    class="pvo-overlay"
    role="dialog"
    aria-modal="true"
    aria-label="Expansão do Campo Visual"
  >
    <div class="pvo-aurora" :class="`phase-${visualPhase}`" aria-hidden="true" />

    <header class="pvo-header">
      <h3 class="pvo-title">Expansão do Campo Visual</h3>
      <p class="pvo-hint">
        Solte o foco central, note as duas bordas da tela ao mesmo tempo e respire sem pressa.
      </p>
    </header>

    <div class="pvo-stage">
      <svg class="pvo-horizon-svg" viewBox="0 0 1000 280" aria-hidden="true">
        <circle class="pvo-moon" cx="500" cy="68" r="20" />
        <ellipse class="pvo-wave" :class="`phase-${visualPhase}`" cx="500" cy="145" rx="220" ry="52" />
        <ellipse class="pvo-wave" :class="`phase-${visualPhase}`" cx="500" cy="145" rx="330" ry="76" />
        <ellipse class="pvo-wave" :class="`phase-${visualPhase}`" cx="500" cy="145" rx="440" ry="100" />
        <circle class="pvo-side-glow" cx="130" cy="145" r="10" />
        <circle class="pvo-side-glow" cx="870" cy="145" r="10" />
        <path
          class="pvo-mountains-far"
          d="M0,245 L140,185 L270,222 L420,168 L560,210 L720,165 L860,215 L1000,180 L1000,280 L0,280 Z"
        />
        <path
          class="pvo-mountains"
          d="M0,260 L110,220 L230,248 L360,205 L500,242 L640,202 L790,245 L910,212 L1000,248 L1000,280 L0,280 Z"
        />
      </svg>

      <div class="pvo-fireflies" aria-hidden="true">
        <span
          v-for="(pos, idx) in FIREFLIES"
          :key="idx"
          class="pvo-firefly"
          :style="{ left: pos.left, top: pos.top, '--d': `${idx * 0.45}s` }"
        />
      </div>
    </div>

    <div class="pvo-breath" role="status" aria-live="polite">
      <p class="pvo-breath-label">{{ breathLabel }}</p>
      <p class="pvo-breath-sub">Fase: {{ phaseSecondsLeft }}s · Restam {{ remaining }}s</p>
      <div class="pvo-cadence" aria-hidden="true">
        <span class="pvo-cadence-pill" :class="{ 'is-active': breathPhase === 'inhale' }">
          Inspire 4s (amplie a periferia)
        </span>
        <span class="pvo-cadence-pill" :class="{ 'is-active': breathPhase === 'exhale' }">
          Expire 6s (relaxe os olhos)
        </span>
      </div>
      <div class="pvo-progress-track" aria-hidden="true">
        <span class="pvo-progress-fill" :style="{ width: `${progressPercent}%` }" />
      </div>
    </div>

    <div class="pvo-actions">
      <button type="button" class="pvo-btn" @click="onClose">Fechar (Esc)</button>
      <button type="button" class="pvo-btn--ghost" @click="togglePause">
        {{ running ? 'Pausar' : 'Retomar' }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

const FIREFLIES = [
  { left: '8%', top: '34%' },
  { left: '14%', top: '58%' },
  { left: '20%', top: '26%' },
  { left: '26%', top: '64%' },
  { left: '11%', top: '72%' },
  { left: '74%', top: '62%' },
  { left: '80%', top: '28%' },
  { left: '86%', top: '56%' },
  { left: '91%', top: '36%' },
  { left: '88%', top: '70%' },
];

const props = withDefaults(
  defineProps<{
    durationSeconds?: number;
    autoStart?: boolean;
  }>(),
  {
    durationSeconds: 25,
    autoStart: true,
  },
);

const emit = defineEmits<{
  done: [];
  close: [];
}>();

const elapsed = ref(0);
const running = ref(false);
const visualPhase = ref<'rest' | 'inhale' | 'exhale'>('rest');
let intervalHandle: ReturnType<typeof setInterval> | null = null;
let startAnimTimer: ReturnType<typeof setTimeout> | null = null;

const remaining = computed(() => Math.max(0, props.durationSeconds - elapsed.value));
const progressPercent = computed(() =>
  Math.min(100, Math.round((elapsed.value / Math.max(1, props.durationSeconds)) * 100)),
);

const cycleSecond = computed(() => elapsed.value % 10);
const breathPhase = computed<'inhale' | 'exhale'>(() => (cycleSecond.value < 4 ? 'inhale' : 'exhale'));
const breathLabel = computed(() =>
  breathPhase.value === 'inhale'
    ? 'Inspire ampliando a visão periférica…'
    : 'Expire longo relaxando o olhar no horizonte…',
);
const phaseSecondsLeft = computed(() =>
  breathPhase.value === 'inhale' ? 4 - cycleSecond.value : 10 - cycleSecond.value,
);

watch(breathPhase, (next) => {
  if (running.value) visualPhase.value = next;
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
    visualPhase.value = breathPhase.value;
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
  if (running.value) stopTimer();
  else start();
}

function onClose() {
  stopTimer();
  emit('close');
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    onClose();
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

<style scoped src="./PanoramicVisionOverlay.css"></style>
