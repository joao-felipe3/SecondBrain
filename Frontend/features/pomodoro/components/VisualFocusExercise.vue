<template>
  <BreathingScene
    role="dialog"
    aria-modal="true"
    aria-label="Foco visual pré-sessão"
    title="Foco Visual &amp; Respiração"
    hint="Fixe o olhar na brasa central e acompanhe o ritmo da respiração."
    :steps="STEPS"
    :phase="breathPhase"
    :label="breathLabel"
    :sub="`Fase: ${phaseSecondsLeft}s · Restam ${remaining}s`"
    :progress="elapsed / Math.max(1, durationSeconds)"
  >
    <button type="button" class="vfe-btn" @click="onSkip">Pular (Esc)</button>
    <button type="button" class="vfe-btn--ghost" @click="togglePause">
      {{ running ? 'Pausar' : 'Retomar' }}
    </button>
  </BreathingScene>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import BreathingScene, { type BreathStep } from '~/components/shared/BreathingScene.vue';

const STEPS: BreathStep[] = [
  { id: 'inhale', text: 'Inspire 4s', seconds: 4, level: 1 },
  { id: 'hold', text: 'Segure 2s', seconds: 2, level: 1.03 },
  { id: 'exhale', text: 'Expire 6s', seconds: 6, level: 0 },
];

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

const elapsed = ref(0);
const running = ref(false);
let intervalHandle: ReturnType<typeof setInterval> | null = null;

const remaining = computed(() => Math.max(0, props.durationSeconds - elapsed.value));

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

function stopTimer() {
  if (intervalHandle !== null) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
  running.value = false;
}

function start() {
  if (running.value) return;
  running.value = true;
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
