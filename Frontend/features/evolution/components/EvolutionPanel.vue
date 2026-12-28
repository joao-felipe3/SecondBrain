<!-- Painel de pedra com cantoneiras de ferro: a pergunta, a resposta em uma frase e o gráfico. -->
<template>
  <section v-if="!waiting" class="evo-panel" :aria-label="title">
    <h2>{{ title }}</h2>
    <div v-if="$slots.head" class="evo-head"><slot name="head" /></div>
    <p v-if="state === 'loading'" class="evo-line" role="status">Consultando os registros…</p>
    <p v-else-if="state === 'failed'" class="evo-line" role="status">
      Não foi possível ler agora.
      <button type="button" class="evo-retry" @click="emit('retry')">Tentar de novo</button>
    </p>
    <template v-else>
      <p v-if="finding" class="evo-line">{{ finding }}</p>
      <EvolutionUnknown v-if="unknown">{{ unknown }}</EvolutionUnknown>
      <slot v-else />
    </template>
  </section>
</template>

<script setup lang="ts">
import { useId } from 'vue';
import EvolutionUnknown from '~/features/evolution/components/EvolutionUnknown.vue';
import type { LoadState } from '~/features/evolution/composables/useEvolution';
import { useWaitingPanel, type Progress } from '~/features/evolution/composables/useLearning';

const props = defineProps<{
  title: string;
  state: LoadState;
  finding?: string;
  /** o que falta para haver gráfico; no lugar dele */
  unknown?: string;
  /** quanto já há do que falta; vira a barrinha do "Ainda aprendendo" no celular */
  progress?: Progress | null;
}>();
const emit = defineEmits<{ retry: [] }>();

/** No celular, o painel sem dados sai do lugar e vira uma linha do "Ainda aprendendo". */
const waiting = useWaitingPanel(useId(), () =>
  props.state === 'ready' && props.unknown
    ? { title: props.title, unknown: props.unknown, progress: props.progress ?? null }
    : null,
);
</script>

<style scoped>
.evo-panel {
  --iron: linear-gradient(#7d7880, #5a555d);
  --iron-low: linear-gradient(#6b666e, #4b464e);
  --rivet: #e2dce2 0 1px, #a19aa3 2px 3px, #2a252b 3.6px 4.4px, #0000 5px;
  position: relative;
  box-sizing: border-box;
  min-width: 0;
  padding: 28px;
  border: 5px solid #38323a;
  border-radius: 6px;
  background: linear-gradient(#ffffff08, #0000 40%), #211c1f;
  box-shadow:
    inset 0 0 0 1px #0a0709,
    inset 0 0 40px #0006,
    0 0 0 1px #0a0709,
    0 10px 24px #000a;
}

/* cantoneiras de ferro com rebites */
.evo-panel::before,
.evo-panel::after {
  content: '';
  position: absolute;
  inset: -7px;
  pointer-events: none;
}

.evo-panel::before {
  background:
    radial-gradient(circle at 7px 7px, var(--rivet)) 0 0 / 40px 40px no-repeat,
    radial-gradient(circle at 33px 7px, var(--rivet)) 100% 0 / 40px 40px no-repeat,
    var(--iron) 0 0 / 40px 14px no-repeat,
    var(--iron) 0 0 / 14px 40px no-repeat,
    var(--iron) 100% 0 / 40px 14px no-repeat,
    var(--iron) 100% 0 / 14px 40px no-repeat;
}

.evo-panel::after {
  background:
    radial-gradient(circle at 7px 33px, var(--rivet)) 0 100% / 40px 40px no-repeat,
    radial-gradient(circle at 33px 33px, var(--rivet)) 100% 100% / 40px 40px no-repeat,
    var(--iron-low) 0 100% / 40px 14px no-repeat,
    var(--iron-low) 0 100% / 14px 40px no-repeat,
    var(--iron-low) 100% 100% / 40px 14px no-repeat,
    var(--iron-low) 100% 100% / 14px 40px no-repeat;
}

h2 {
  color: #f6e3b8;
  font: 400 1.56rem/1.2 var(--font-guild-title);
}

.evo-line {
  margin: 4px 0 14px;
}

.evo-retry {
  min-height: 44px;
  padding: 0 8px;
  color: #ffe19a;
  text-decoration: underline;
}

/* no celular: papel de algodão com filigrana; as variáveis clareiam os gráficos e controles de dentro */
html.is-phone .evo-panel {
  --evo-ink: #2c1b0d;
  --evo-muted: #6b4f30;
  --evo-accent: #7a3412;
  --evo-heading: #5a2a12;
  --evo-value: #5a2a12;
  --evo-good: #3f6b22;
  --evo-line: rgba(169, 130, 72, 0.45);
  --evo-box: rgba(255, 249, 232, 0.72);
  --evo-field: #fffaf0;
  --evo-empty: #d9c49a;
  padding: 24px 18px 36px;
  border: 1px solid #a98248;
  border-radius: 14px;
  background:
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='46' height='46'%3E%3Cg transform='translate(0)' fill='none' stroke='%239a6a24' stroke-width='1.5' stroke-linecap='round'%3E%3Cpath d='M3 44V14Q3 3 14 3H44'/%3E%3Cpath d='M8 30V16Q8 8 16 8H30'/%3E%3Cpath d='M8 16q10-2 10 8q-6 1-5-5M16 8q-2 10 8 10q1-6-5-5'/%3E%3Cpath d='M3 44l3-4-3-4M44 3l-4 3-4-3'/%3E%3C/g%3E%3C/svg%3E")
      7px 7px no-repeat,
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='46' height='46'%3E%3Cg transform='translate(46) scale(-1 1)' fill='none' stroke='%239a6a24' stroke-width='1.5' stroke-linecap='round'%3E%3Cpath d='M3 44V14Q3 3 14 3H44'/%3E%3Cpath d='M8 30V16Q8 8 16 8H30'/%3E%3Cpath d='M8 16q10-2 10 8q-6 1-5-5M16 8q-2 10 8 10q1-6-5-5'/%3E%3Cpath d='M3 44l3-4-3-4M44 3l-4 3-4-3'/%3E%3C/g%3E%3C/svg%3E")
      right 7px top 7px no-repeat,
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='46' height='46'%3E%3Cg transform='translate(0 46) scale(1 -1)' fill='none' stroke='%239a6a24' stroke-width='1.5' stroke-linecap='round'%3E%3Cpath d='M3 44V14Q3 3 14 3H44'/%3E%3Cpath d='M8 30V16Q8 8 16 8H30'/%3E%3Cpath d='M8 16q10-2 10 8q-6 1-5-5M16 8q-2 10 8 10q1-6-5-5'/%3E%3Cpath d='M3 44l3-4-3-4M44 3l-4 3-4-3'/%3E%3C/g%3E%3C/svg%3E")
      left 7px bottom 7px no-repeat,
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='46' height='46'%3E%3Cg transform='translate(46 46) scale(-1)' fill='none' stroke='%239a6a24' stroke-width='1.5' stroke-linecap='round'%3E%3Cpath d='M3 44V14Q3 3 14 3H44'/%3E%3Cpath d='M8 30V16Q8 8 16 8H30'/%3E%3Cpath d='M8 16q10-2 10 8q-6 1-5-5M16 8q-2 10 8 10q1-6-5-5'/%3E%3Cpath d='M3 44l3-4-3-4M44 3l-4 3-4-3'/%3E%3C/g%3E%3C/svg%3E")
      right 7px bottom 7px no-repeat,
    linear-gradient(rgba(255, 246, 224, 0.13), rgba(122, 74, 24, 0.09)),
    url(/imagens/phone/cotton.webp) 0 0 / 420px;
  box-shadow:
    inset 0 0 0 3px #f3e3c0,
    inset 0 0 0 4px rgba(184, 146, 90, 0.53),
    0 8px 18px rgba(0, 0, 0, 0.53);
  color: var(--evo-ink);
  color-scheme: light;
}

html.is-phone .evo-panel::before,
html.is-phone .evo-panel::after {
  display: none;
}

html.is-phone .evo-panel h2 {
  margin: 0 0 8px;
  color: var(--evo-heading);
  font-size: 1.28rem;
  text-align: center;
}

html.is-phone .evo-panel h2::after {
  content: '';
  display: block;
  width: 150px;
  height: 12px;
  margin: 6px auto 0;
  background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='150' height='12'%3E%3Cpath d='M5 6H62M88 6H145' stroke='%239a6a24' stroke-width='1.3'/%3E%3Cpath d='M75 1l5 5-5 5-5-5z' fill='%239a6a24'/%3E%3C/svg%3E")
    center no-repeat;
}

/* escolhas viram pastilhas */
html.is-phone .evo-panel :deep(.evo-switch) {
  gap: 6px;
  overflow: visible;
  border: 0;
  background: none;
  box-shadow: none;
}

html.is-phone .evo-panel :deep(.evo-switch button) {
  border: 1px solid #a98248;
  border-radius: 99px;
  color: #5a3c1c;
}

html.is-phone .evo-panel :deep(.evo-switch button[aria-pressed='true']) {
  border-color: #5a2a12;
  background: #5a2a12;
  box-shadow: inset 0 0 0 1.5px #d9a94e;
  color: #fbeac4;
}

.evo-head {
  display: flex;
  justify-content: center;
  margin-bottom: 8px;
}
</style>
