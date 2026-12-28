<!-- Um frasco por projeto: o líquido é o que já está feito e a seta dourada, onde o plano esperava estar hoje. -->
<template>
  <ul class="flasks">
    <li v-for="(project, n) in projects" :key="project.id" tabindex="0" v-on="tipOn(flaskTip(project))">
      <svg viewBox="-6 0 106 126" aria-hidden="true">
        <defs>
          <clipPath :id="`${id}-${n}`"><path :d="BODY" /></clipPath>
        </defs>
        <path :d="BODY" fill="#3a3439" />
        <g :clip-path="`url(#${id}-${n})`">
          <path
            v-if="project.done"
            class="wave"
            fill="#12a594"
            :style="{ animationDuration: `${5 + (n % 3)}s` }"
            :d="`M0 ${y(project.done)}q10-3.5 20 0t20 0t20 0t20 0t20 0t20 0t20 0V126H0Z`"
          />
          <path v-if="project.done" fill="#0a6358" opacity=".55" d="M0 108H100V126H0Z" />
          <template v-if="project.done > 10">
            <circle
              v-for="(x, i) in [30, 52, 70]"
              :key="x"
              class="bubble"
              :cx="x"
              cy="112"
              :r="2.4 - i * 0.4"
              fill="#a5f0e6"
              :style="{
                '--up': `${y(project.done) - 108}px`,
                animationDelay: `${-(i * 1.4 + n * 0.6)}s`,
                animationDuration: `${3.6 + i * 0.7}s`,
              }"
            />
          </template>
          <path
            v-if="project.planned !== null"
            stroke="#ffe19a"
            stroke-width="1.5"
            stroke-dasharray="4 3"
            :d="`M14 ${y(project.planned)}H86`"
          />
        </g>
        <path
          v-for="mark in [25, 50, 75]"
          :key="mark"
          stroke="#e9dfe6"
          stroke-width="1.5"
          opacity=".55"
          :d="`M78 ${y(mark)}H86`"
        />
        <path :d="BODY" fill="none" stroke="#cfc6cd" stroke-width="2.5" />
        <path d="M22 66V98" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".35" />
        <rect x="33" y="15" width="34" height="6" rx="3" fill="#cfc6cd" />
        <path d="M40 15L38 3H62L60 15Z" fill="#a8764a" />
        <path
          v-if="project.planned !== null"
          class="plan"
          fill="#ffcf5e"
          stroke="#211c1f"
          stroke-width="1.5"
          :d="`M-4 ${y(project.planned) - 7}L11 ${y(project.planned)}L-4 ${y(project.planned) + 7}Z`"
        />
      </svg>
      <div class="text">
        <b>{{ project.name }}</b>
        <div class="done">{{ project.done }}% feito</div>
        <p>
          {{
            project.forecast.remainingHours === 0
              ? 'Tudo o que estava previsto está feito.'
              : forecastSentence(project.forecast)
          }}
        </p>
      </div>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { useId } from 'vue';
import { useChartTip } from '~/features/evolution/composables/useChartTip';
import { flaskTip, type EvolutionProject } from '~/features/evolution/utils/evolution';
import { forecastSentence } from '~/features/projects/composables/usePace';

defineProps<{ projects: EvolutionProject[] }>();
const { tipOn } = useChartTip();
const id = useId();

const BODY =
  'M38 18V34Q38 43 26 47Q14 51 14 64V106Q14 120 28 120H72Q86 120 86 106V64Q86 51 74 47Q62 43 62 34V18Z';
/** O bojo vai de 0% embaixo a 100% no ombro do frasco. */
const y = (percent: number) => 118 - (68 * percent) / 100;
</script>

<style scoped>
.flasks {
  display: grid;
  gap: 14px;
  padding: 0;
  list-style: none;
}

li {
  display: grid;
  grid-template-columns: 104px minmax(0, 1fr);
  gap: 18px;
  align-items: center;
}

li:focus-visible {
  outline: 3px solid var(--evo-accent, #ffe19a);
  outline-offset: 3px;
}

svg {
  display: block;
  overflow: visible;
  width: 100%;
}

.text {
  overflow-wrap: anywhere;
}

.text b {
  font-weight: 600;
}

.text p {
  margin-top: 2px;
  color: var(--evo-muted, #c9bfb6);
  font-size: 0.875rem;
}

.done {
  font-size: 1.25rem;
  font-weight: 600;
  line-height: 1.3;
}

/* sem trava de prefers-reduced-motion, como as chamas das salas: no Windows com os efeitos de animação desligados o
   navegador sempre pede "reduzir", e a cena ficaria parada */
.wave {
  animation: wave 5s linear infinite;
}

.bubble {
  animation: rise 4s ease-in infinite;
}

@keyframes wave {
  to {
    transform: translateX(-40px);
  }
}

@keyframes rise {
  from {
    opacity: 0;
    transform: none;
  }
  15%,
  85% {
    opacity: 0.8;
  }
  to {
    opacity: 0;
    transform: translateY(var(--up));
  }
}
</style>
