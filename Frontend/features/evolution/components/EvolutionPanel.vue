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
      <EvolutionUnknown v-if="unknown">{{ unknown }}</EvolutionUnknown>
      <slot v-else />
    </template>
  </section>
</template>

<script setup lang="ts">
import EvolutionUnknown from '~/features/evolution/components/EvolutionUnknown.vue';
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

html.is-phone .evo-panel {
  --iron: linear-gradient(#9b7844, #664922);
  --iron-low: linear-gradient(#7d5f34, #4c3518);
  padding: 20px 16px;
  border: 2px solid #5f472e;
  border-radius: 8px;
  background:
    radial-gradient(ellipse at 50% 0%, rgba(255, 214, 138, 0.08), transparent 56%),
    linear-gradient(180deg, rgba(44, 28, 18, 0.92), rgba(26, 17, 12, 0.96));
  box-shadow:
    inset 0 1px 0 rgba(255, 232, 184, 0.14),
    inset 0 0 32px rgba(0, 0, 0, 0.42),
    0 8px 20px rgba(0, 0, 0, 0.54);
}

html.is-phone .evo-panel h2 {
  padding-bottom: 6px;
  margin-bottom: 6px;
  border-bottom: 1px dashed rgba(204, 158, 86, 0.34);
  font-size: 1.42rem;
}
</style>
