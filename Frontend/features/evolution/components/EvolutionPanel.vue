<!-- Painel de pedra com cantoneiras de ferro: a pergunta, a resposta em uma frase e o gráfico. -->
<template>
  <section class="evo-panel" :aria-label="title">
    <h2>{{ title }}</h2>
    <p v-if="state === 'loading'" class="evo-line" role="status">Consultando os registros…</p>
    <p v-else-if="state === 'failed'" class="evo-line" role="status">
      Não foi possível ler agora.
      <button type="button" class="evo-retry" @click="emit('retry')">Tentar de novo</button>
    </p>
    <template v-else>
      <p v-if="finding" class="evo-line">{{ finding }}</p>
      <div v-if="unknown" class="evo-unknown">
        <strong>Ainda não sei</strong>
        {{ unknown }}
      </div>
      <slot v-else />
    </template>
  </section>
</template>

<script setup lang="ts">
import type { LoadState } from '~/features/evolution/composables/useEvolution';

defineProps<{
  title: string;
  state: LoadState;
  finding?: string;
  /** o que falta para haver gráfico; no lugar dele */
  unknown?: string;
}>();
const emit = defineEmits<{ retry: [] }>();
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

.evo-unknown {
  margin-top: 14px;
  padding: 26px 18px;
  border: 1px dashed #8a7a62;
  color: #c9bfb6;
  text-align: center;
}

.evo-unknown strong {
  display: block;
  color: #f5ecd6;
  font-size: 1.12rem;
}

html.is-phone .evo-panel {
  padding: 22px 18px;
}
</style>
