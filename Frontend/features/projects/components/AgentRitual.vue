<template>
  <div :class="['ritual', `is-${run.status}`]" data-testid="agent-ritual">
    <!-- faíscas que sobem enquanto a magia acontece -->
    <div class="sparks" aria-hidden="true">
      <span
        v-for="spark in SPARKS"
        :key="spark.id"
        class="spark"
        :style="{
          left: `${spark.left}%`,
          animationDelay: `${spark.delay}s`,
          animationDuration: `${spark.duration}s`,
          '--drift': `${spark.drift}px`,
          '--size': `${spark.size}px`,
        }"
      />
    </div>

    <!-- O círculo de invocação: gira enquanto o agente trabalha, explode em luz quando o plano está pronto -->
    <div class="hero">
      <div class="circle" aria-hidden="true">
        <span class="circle-aura" />
        <svg class="circle-svg" viewBox="0 0 200 200">
          <defs>
            <linearGradient id="ritual-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="#fff2b3" />
              <stop offset="1" stop-color="#d4a017" />
            </linearGradient>
          </defs>
          <circle class="c-line" cx="100" cy="100" r="97" />
          <circle class="c-line c-line--dash" cx="100" cy="100" r="91" />
          <g class="spin spin--slow">
            <circle class="c-line" cx="100" cy="100" r="76" />
            <text
              v-for="rune in RUNES"
              :key="rune.id"
              class="c-rune"
              :x="rune.x"
              :y="rune.y"
              text-anchor="middle"
              dominant-baseline="central"
              :transform="`rotate(${rune.rot} ${rune.x} ${rune.y})`"
            >
              {{ rune.glyph }}
            </text>
            <circle class="c-line" cx="100" cy="100" r="62" />
          </g>
          <g class="spin spin--rev">
            <polygon class="c-star" :points="TRIANGLE_UP" />
            <polygon class="c-star" :points="TRIANGLE_DOWN" />
          </g>
          <circle class="c-line c-line--soft" cx="100" cy="100" r="34" />
        </svg>
        <span class="circle-core">{{ orbGlyph }}</span>
      </div>
      <p class="hero-headline" data-testid="agent-headline">{{ headline }}</p>
      <p class="hero-flavor" data-testid="agent-flavor" aria-live="polite">{{ flavor }}</p>
    </div>

    <!-- Mana: o limite de chamadas de IA da execução; tempo desde que começou -->
    <div class="mana" aria-label="Chamadas de IA gastas">
      <div class="mana-head">
        <span data-testid="agent-budget"
          >✨ Mana de IA: {{ run.spent.calls }} de {{ run.limits.maxCalls }} chamadas</span
        >
        <span v-if="showClock" class="mana-clock" data-testid="agent-clock">⏳ {{ clock }}</span>
      </div>
      <div
        class="mana-track"
        role="progressbar"
        :aria-valuenow="manaPct"
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <span class="mana-fill" :style="{ width: `${manaPct}%` }" />
      </div>
    </div>

    <!-- A trilha de runas: cada etapa acende quando termina -->
    <ol class="trail" data-testid="agent-steps">
      <li
        v-for="step in run.steps"
        :key="step.id"
        :class="['rune-step', `is-${step.status}`]"
        :data-testid="`agent-step-${step.id}`"
      >
        <span class="rune" aria-hidden="true">
          <span class="rune-glyph">{{ STEP_ICON[step.id] ?? '✦' }}</span>
          <span v-if="step.status === 'done'" class="rune-badge">✓</span>
          <span
            v-else-if="step.status === 'needs_attention' || step.status === 'failed'"
            class="rune-badge is-bad"
            >!</span
          >
        </span>
        <span class="rune-body">
          <span class="rune-name">{{ AGENT_STEP_LABELS[step.id] ?? step.id }}</span>
          <span class="rune-state">{{ stateText(step) }}</span>
          <span v-if="resultOf(step)" class="rune-result" :data-testid="`agent-result-${step.id}`">{{
            resultOf(step)
          }}</span>
          <ul v-if="step.violations.length || step.notes.length || step.error" class="rune-notes">
            <li v-for="(v, i) in step.violations" :key="`v${i}`" class="is-warn">{{ v }}</li>
            <li v-if="step.error" class="is-warn">{{ step.error }}</li>
            <li v-for="(n, i) in step.notes" :key="`n${i}`">{{ n }}</li>
          </ul>
        </span>
      </li>
    </ol>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  AGENT_STEP_FLAVOR,
  AGENT_STEP_LABELS,
  agentStepResult,
  type AgentRun,
  type AgentStepState,
} from '~/features/projects/composables/useAgentRun';

const props = defineProps<{ run: AgentRun }>();

const RUNE_GLYPHS = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊ';
const RUNES = Array.from(RUNE_GLYPHS).map((glyph, i, all) => {
  const angle = (i / all.length) * Math.PI * 2 - Math.PI / 2;
  return {
    id: i,
    glyph,
    x: +(100 + 69 * Math.cos(angle)).toFixed(2),
    y: +(100 + 69 * Math.sin(angle)).toFixed(2),
    rot: Math.round((angle * 180) / Math.PI + 90),
  };
});
function triangle(offsetDeg: number): string {
  return [0, 120, 240]
    .map((deg) => {
      const a = ((deg + offsetDeg - 90) * Math.PI) / 180;
      return `${(100 + 56 * Math.cos(a)).toFixed(2)},${(100 + 56 * Math.sin(a)).toFixed(2)}`;
    })
    .join(' ');
}
const TRIANGLE_UP = triangle(0);
const TRIANGLE_DOWN = triangle(180);
// posições fixas (nada de Math.random: o render fica estável e testável)
const SPARKS = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: (i * 37 + 11) % 97,
  delay: +(((i * 53) % 90) / 10).toFixed(1),
  duration: 6 + ((i * 7) % 6),
  drift: ((i * 29) % 70) - 35,
  size: 2 + (i % 3),
}));

const STEP_ICON: Record<string, string> = {
  smart: '🎯',
  wbs: '🌳',
  waves: '🌊',
  pace: '⏱️',
  risks: '⚠️',
  calibration: '📏',
};

// um relógio por segundo, só enquanto a execução roda: tempo decorrido e a frase que troca a cada poucos segundos
const now = ref(Date.now());
const mountedAt = Date.now();
let ticker: ReturnType<typeof setInterval> | null = null;
onMounted(() => {
  ticker = setInterval(() => (now.value = Date.now()), 1000);
});
onBeforeUnmount(() => {
  if (ticker) clearInterval(ticker);
});

const isRunning = computed(() => props.run.status === 'running');
const showClock = computed(() => isRunning.value);
const startedAt = computed(() => {
  const created = props.run.createdAt ? Date.parse(props.run.createdAt) : NaN;
  return Number.isFinite(created) ? created : mountedAt;
});
const elapsedSeconds = computed(() => Math.max(0, Math.floor((now.value - startedAt.value) / 1000)));
const clock = computed(() => {
  const m = Math.floor(elapsedSeconds.value / 60);
  const s = elapsedSeconds.value % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
});

const manaPct = computed(() => {
  const { calls } = props.run.spent;
  const { maxCalls } = props.run.limits;
  return maxCalls > 0 ? Math.min(100, Math.round((calls / maxCalls) * 100)) : 0;
});

const activeStep = computed(() => props.run.steps.find((s) => s.status === 'running'));
const doneCount = computed(() => props.run.steps.filter((s) => s.status === 'done').length);
const totalCount = computed(() => props.run.steps.filter((s) => s.status !== 'skipped').length);

const orbGlyph = computed(() => {
  switch (props.run.status) {
    case 'ready':
    case 'approved':
      return '✨';
    case 'needs_attention':
    case 'budget_exhausted':
    case 'interrupted':
      return '⚠️';
    case 'failed':
      return '💀';
    default:
      return '🔮';
  }
});

const headline = computed(() => {
  switch (props.run.status) {
    case 'running':
      return activeStep.value
        ? `${AGENT_STEP_LABELS[activeStep.value.id] ?? activeStep.value.id} · etapa ${doneCount.value + 1} de ${totalCount.value}`
        : 'O agente está conjurando o seu plano…';
    case 'ready':
      return 'O plano está pronto para a sua aprovação';
    case 'approved':
      return 'Plano gravado no projeto';
    case 'budget_exhausted':
      return 'A mana de IA desta execução acabou';
    case 'needs_attention':
      return 'O conselho pede a sua decisão';
    case 'interrupted':
      return 'A conjuração foi interrompida';
    case 'failed':
      return 'A conjuração falhou';
    default:
      return 'Execução encerrada';
  }
});

const flavor = computed(() => {
  if (!isRunning.value) return '';
  const step = activeStep.value;
  if (!step) return 'Preparando o círculo de invocação…';
  if (step.attempts > 1) {
    return `O conselho recusou o resultado e o agente refaz a etapa (tentativa ${step.attempts}).`;
  }
  const lines = AGENT_STEP_FLAVOR[step.id] ?? [];
  if (!lines.length) return 'Trabalhando…';
  return lines[Math.floor(elapsedSeconds.value / 4) % lines.length];
});

function stateText(step: AgentStepState): string {
  if (step.status === 'running')
    return step.attempts > 1 ? `tentativa ${step.attempts}` : 'em andamento';
  if (step.status === 'skipped') return 'não pedida';
  if (step.status === 'done' && step.attempts > 1) return `ok na tentativa ${step.attempts}`;
  if (step.status === 'needs_attention') return 'precisa da sua decisão';
  if (step.status === 'failed') return 'falhou';
  if (step.status === 'pending') return 'aguardando';
  return '';
}

/** O resultado da etapa, em uma linha, assim que ela termina (vem do rascunho parcial que o servidor já devolve). */
function resultOf(step: AgentStepState): string | null {
  return step.status === 'done' ? agentStepResult(step.id, props.run.draft) : null;
}
</script>

<style scoped src="./AgentRitual.css"></style>
