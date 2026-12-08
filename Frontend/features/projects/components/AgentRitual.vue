<template>
  <div :class="['ritual', `is-${run.status}`]" data-testid="agent-ritual">
    <!-- O orbe: gira enquanto o agente trabalha, acende quando o plano está pronto -->
    <div class="orb-wrap">
      <div class="orb" aria-hidden="true">
        <span class="orb-ring orb-ring--outer" />
        <span class="orb-ring orb-ring--inner" />
        <span class="orb-core">{{ orbGlyph }}</span>
      </div>
      <div class="orb-text">
        <p class="orb-headline" data-testid="agent-headline">{{ headline }}</p>
        <p class="orb-flavor" data-testid="agent-flavor" aria-live="polite">{{ flavor }}</p>
      </div>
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

<style scoped>
.ritual {
  position: relative;
  overflow: hidden;
  padding: 1.1rem 1.25rem 1rem;
  border-radius: 14px;
  color: #efe6ff;
  background:
    radial-gradient(ellipse at 50% -10%, rgba(139, 92, 246, 0.38), transparent 62%),
    linear-gradient(180deg, #1c1342 0%, #120c2c 100%);
  border: 1px solid rgba(250, 204, 21, 0.4);
  box-shadow:
    inset 0 0 44px rgba(99, 60, 200, 0.32),
    0 0 26px rgba(250, 204, 21, 0.1);
}
/* céu estrelado */
.ritual::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    radial-gradient(1.5px 1.5px at 12% 22%, rgba(255, 255, 255, 0.9), transparent),
    radial-gradient(1px 1px at 78% 14%, rgba(255, 255, 255, 0.8), transparent),
    radial-gradient(1.5px 1.5px at 88% 62%, rgba(250, 230, 160, 0.9), transparent),
    radial-gradient(1px 1px at 30% 80%, rgba(255, 255, 255, 0.7), transparent),
    radial-gradient(1px 1px at 55% 40%, rgba(200, 180, 255, 0.8), transparent);
  animation: twinkle 5s ease-in-out infinite;
}

.orb-wrap {
  position: relative;
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-bottom: 0.9rem;
}
.orb {
  position: relative;
  flex: none;
  width: 78px;
  height: 78px;
}
.orb-ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  -webkit-mask: radial-gradient(circle, transparent 58%, #000 60%);
  mask: radial-gradient(circle, transparent 58%, #000 60%);
}
.orb-ring--outer {
  background: conic-gradient(from 0deg, #facc15, transparent 35%, #a78bfa 55%, transparent 80%, #facc15);
  animation: spin 7s linear infinite;
}
.orb-ring--inner {
  inset: 9px;
  background: conic-gradient(
    from 90deg,
    #67e8f9,
    transparent 40%,
    #f0abfc 65%,
    transparent 90%,
    #67e8f9
  );
  animation: spin 4.5s linear infinite reverse;
}
.orb-core {
  position: absolute;
  inset: 20px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  font-size: 1.35rem;
  background: radial-gradient(circle, rgba(250, 204, 21, 0.3), rgba(60, 30, 120, 0.1) 70%);
  animation: pulse 2.6s ease-in-out infinite;
}
.is-ready .orb-ring,
.is-approved .orb-ring {
  animation-duration: 16s;
}
.is-needs_attention .orb-ring,
.is-budget_exhausted .orb-ring,
.is-interrupted .orb-ring,
.is-failed .orb-ring {
  animation-play-state: paused;
  filter: saturate(0.4);
}
.orb-text {
  min-width: 0;
}
.orb-headline {
  margin: 0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.02rem;
  color: #fde68a;
  text-shadow: 0 0 10px rgba(250, 204, 21, 0.35);
}
.orb-flavor {
  margin: 0.2rem 0 0;
  min-height: 1.2em;
  font-size: 0.82rem;
  font-style: italic;
  color: #c7b8f0;
}

.mana {
  position: relative;
  margin-bottom: 1rem;
}
.mana-head {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.25rem;
  font-size: 0.75rem;
  color: #bfd9ff;
}
.mana-clock {
  color: #fde68a;
  font-variant-numeric: tabular-nums;
}
.mana-track {
  height: 9px;
  border-radius: 99px;
  overflow: hidden;
  background: rgba(8, 5, 24, 0.7);
  border: 1px solid rgba(147, 197, 253, 0.35);
}
.mana-fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #38bdf8, #818cf8 60%, #c084fc);
  box-shadow: 0 0 10px rgba(129, 140, 248, 0.7);
  transition: width 0.6s ease;
}

.trail {
  position: relative;
  list-style: none;
  margin: 0;
  padding: 0;
}
.rune-step {
  position: relative;
  display: flex;
  gap: 0.75rem;
  padding-bottom: 0.7rem;
}
.rune-step:last-child {
  padding-bottom: 0;
}
/* o fio que liga as runas; acende até a etapa concluída */
.rune-step:not(:last-child)::before {
  content: '';
  position: absolute;
  left: 17px;
  top: 36px;
  bottom: -2px;
  width: 2px;
  background: rgba(167, 139, 250, 0.25);
}
.rune-step.is-done:not(:last-child)::before {
  background: linear-gradient(180deg, #facc15, rgba(250, 204, 21, 0.45));
  box-shadow: 0 0 6px rgba(250, 204, 21, 0.6);
}
.rune {
  position: relative;
  flex: none;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  font-size: 1.05rem;
  background: rgba(30, 20, 70, 0.9);
  border: 2px solid rgba(167, 139, 250, 0.35);
  filter: grayscale(0.7) brightness(0.8);
  transition: all 0.4s ease;
}
.is-running .rune {
  filter: none;
  border-color: #67e8f9;
  box-shadow: 0 0 14px rgba(103, 232, 249, 0.75);
  animation: pulse 1.8s ease-in-out infinite;
}
.is-done .rune {
  filter: none;
  border-color: #facc15;
  background: radial-gradient(circle, rgba(250, 204, 21, 0.28), rgba(30, 20, 70, 0.9));
  box-shadow: 0 0 12px rgba(250, 204, 21, 0.55);
}
.is-needs_attention .rune,
.is-failed .rune {
  filter: none;
  border-color: #fb923c;
  box-shadow: 0 0 12px rgba(251, 146, 60, 0.65);
}
.is-skipped .rune {
  opacity: 0.45;
}
.rune-badge {
  position: absolute;
  right: -4px;
  bottom: -4px;
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  font-size: 0.65rem;
  font-weight: 700;
  color: #1c1342;
  background: #facc15;
}
.rune-badge.is-bad {
  background: #fb923c;
}
.rune-body {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.15rem 0.5rem;
  min-width: 0;
  padding-top: 0.35rem;
}
.rune-name {
  font-size: 0.92rem;
  font-weight: 600;
  color: #f5efff;
}
.is-pending .rune-name,
.is-skipped .rune-name {
  color: #9a8bc4;
  font-weight: 500;
}
.rune-state {
  font-size: 0.74rem;
  color: #a99bd6;
}
.is-running .rune-state {
  color: #67e8f9;
}
.rune-result {
  flex-basis: 100%;
  font-size: 0.8rem;
  color: #fde68a;
}
.rune-notes {
  flex-basis: 100%;
  margin: 0.15rem 0 0;
  padding-left: 1rem;
  font-size: 0.76rem;
  color: #cfc3f2;
}
.rune-notes .is-warn {
  color: #fdba74;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
@keyframes pulse {
  0%,
  100% {
    transform: scale(1);
    opacity: 0.95;
  }
  50% {
    transform: scale(1.07);
    opacity: 1;
  }
}
@keyframes twinkle {
  0%,
  100% {
    opacity: 0.55;
  }
  50% {
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ritual::before,
  .orb-ring,
  .orb-core,
  .is-running .rune {
    animation: none !important;
  }
  .mana-fill {
    transition: none;
  }
}
</style>
