<template>
  <!-- O objetivo SMART recém-gerado, para conferir antes de salvar: o resumo e a conta do tempo em cima, critérios embaixo -->
  <div class="sheet">
    <p class="sheet-summary">{{ objective.summary }}</p>

    <section class="sheet-reality" :class="{ 'is-adjusted': reality?.adjusted }">
      <h3 class="sheet-title">Esforço real × prazo</h3>
      <dl class="sheet-facts">
        <div v-if="reality">
          <dt>Esforço estimado</dt>
          <dd>{{ reality.effortText }}</dd>
        </div>
        <div>
          <dt>Dedicação</dt>
          <dd v-if="hasWeeklyHours">{{ objective.weeklyHours }}h por semana</dd>
          <dd v-else>Não informada</dd>
        </div>
        <div v-if="reality?.deadlineText">
          <dt>Prazo {{ reality.adjusted ? 'ajustado' : 'final' }}</dt>
          <dd>{{ reality.deadlineText }}</dd>
        </div>
      </dl>
      <p v-if="reality?.paceText" class="sheet-note">{{ reality.paceText }}</p>
      <p v-if="reality?.adjustmentText" class="sheet-note">{{ reality.adjustmentText }}</p>
      <p v-if="reality?.basis" class="sheet-note">Base da estimativa: {{ reality.basis }}</p>
    </section>

    <dl class="sheet-criteria">
      <div v-for="criterion in CRITERIA" :key="criterion.field" class="sheet-criterion">
        <span class="sheet-letter" aria-hidden="true">{{ criterion.letter }}</span>
        <div>
          <dt>{{ criterion.title }}</dt>
          <dd>{{ objective[criterion.field] }}</dd>
        </div>
      </div>
    </dl>

    <section v-if="objective.risks?.length">
      <h3 class="sheet-title">Riscos identificados</h3>
      <ul class="sheet-risks">
        <li v-for="(risk, index) in objective.risks" :key="index">{{ risk }}</li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { SmartObjective } from '~/features/projects/composables/useProjectPlanner';
import type { SmartRealitySummary } from '~/features/projects/composables/useSmartReality';

const props = defineProps<{ objective: SmartObjective; reality: SmartRealitySummary | null }>();

const hasWeeklyHours = computed(() => Number(props.objective.weeklyHours) > 0);

/** As letras são as da sigla em inglês; o nome do critério vem em português. */
const CRITERIA = [
  { field: 'specific', letter: 'S', title: 'Específico' },
  { field: 'measurable', letter: 'M', title: 'Mensurável' },
  { field: 'achievable', letter: 'A', title: 'Atingível' },
  { field: 'relevant', letter: 'R', title: 'Relevante' },
  { field: 'temporal', letter: 'T', title: 'Temporal' },
] as const;
</script>

<style scoped>
.sheet {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  font-size: 1.2rem;
  line-height: 1.4;
}

.sheet p,
.sheet dl,
.sheet dd {
  margin: 0;
}

.sheet-summary {
  font-size: 1.35rem;
}

.sheet-title {
  margin: 0 0 0.4rem;
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.35rem;
  font-weight: 400;
  color: var(--ink-soft);
}

.sheet-reality {
  padding: 0.7rem 0.9rem;
  border: 2px solid rgba(36, 16, 2, 0.4);
  border-radius: 7px 11px 8px 10px;
  background: rgba(255, 247, 222, 0.62);
}

/* o prazo pedido não cabia no ritmo: a caixa avisa */
.sheet-reality.is-adjusted {
  border-color: rgba(160, 100, 10, 0.8);
  background: rgba(220, 160, 50, 0.25);
}

.sheet-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 1.8rem;
}

.sheet-facts dt {
  font-size: 1.05rem;
  color: var(--ink-soft);
}

.sheet-facts dd {
  font-size: 1.35rem;
}

.sheet .sheet-note {
  margin-top: 0.4rem;
  font-size: 1.1rem;
  font-style: italic;
  color: var(--ink-soft);
}

.sheet-criteria {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.sheet-criterion {
  display: flex;
  gap: 0.8rem;
}

.sheet-criterion dt {
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.3rem;
  line-height: 1.2;
  color: var(--seal-red);
}

.sheet-letter {
  display: grid;
  flex: none;
  place-items: center;
  width: 2.2rem;
  height: 2.2rem;
  border-radius: 47% 53% 45% 55% / 52% 46% 54% 48%;
  background: radial-gradient(circle at 36% 30%, #d25540, #96241a 55%, #5c0f0a);
  box-shadow:
    inset 0 0 0 2px rgba(70, 8, 4, 0.45),
    0 2px 4px rgba(40, 12, 4, 0.45);
  font-size: 1.25rem;
  color: #f6d9a8;
}

.sheet-risks {
  margin: 0;
  padding-left: 1.4rem;
}

.sheet-risks li + li {
  margin-top: 0.3rem;
}
</style>
