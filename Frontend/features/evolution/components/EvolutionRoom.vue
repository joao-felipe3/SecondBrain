<!--
  Evolução (Fase 17, item 3): a oficina do alquimista, com os gráficos do que a pessoa já registrou. A mesma tela serve o
  computador e o celular. Só compara a pessoa com o próprio passado: sem nota, moeda nem sequência.
-->
<template>
  <div class="evolution">
    <header class="top">
      <div class="art" aria-hidden="true">
        <img :src="ART" alt="" />
        <i class="glow" style="top: 25%; left: 27.3%" />
        <i class="glow" style="top: 12%; left: 95.3%" />
      </div>
      <div class="head">
        <h1>Evolução</h1>
        <p>Seu ritmo comparado só com o seu próprio passado.</p>
      </div>
      <svg class="beam" aria-hidden="true">
        <defs>
          <pattern :id="runesId" width="340" height="26" patternUnits="userSpaceOnUse">
            <g fill="none">
              <g stroke="#b98a55" stroke-width="2" opacity=".55" transform="translate(1 1.4)">
                <path v-for="(rune, i) in RUNES" :key="i" :transform="spot(i)" :d="rune" />
              </g>
              <g stroke="#160b05" stroke-width="2.6">
                <path v-for="(rune, i) in RUNES" :key="i" :transform="spot(i)" :d="rune" />
              </g>
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="26" :fill="`url(#${runesId})`" />
      </svg>
    </header>

    <div class="controls">
      <EvolutionSwitch v-model="tab" title class="tabs" label="Visão" :options="TABS" />
      <EvolutionSwitch v-model="period" label="Período" :options="PERIODS" />
      <span v-if="until">Semanas completas, até {{ longDay(until) }}</span>
    </div>

    <main>
      <template v-if="tab === 'time'">
        <TimePanel class="wide" :view="time.data.value" :state="time.state.value" @retry="time.load" />
        <WherePanel :view="time.data.value" :state="time.state.value" @retry="time.load" />
        <ProjectsPanel
          :view="projects.data.value"
          :state="projects.state.value"
          @retry="projects.load"
        />
      </template>
      <FocusPanels
        v-else-if="tab === 'focus'"
        :view="focus.data.value"
        :state="focus.state.value"
        @retry="focus.load"
      />
      <TasksPanels v-else :view="tasks.data.value" :state="tasks.state.value" @retry="tasks.load" />
    </main>
    <ChartTip />
  </div>
</template>

<script setup lang="ts">
import { useId } from 'vue';
import ChartTip from '~/features/evolution/components/ChartTip.vue';
import EvolutionSwitch from '~/features/evolution/components/EvolutionSwitch.vue';
import FocusPanels from '~/features/evolution/components/FocusPanels.vue';
import ProjectsPanel from '~/features/evolution/components/ProjectsPanel.vue';
import TasksPanels from '~/features/evolution/components/TasksPanels.vue';
import TimePanel from '~/features/evolution/components/TimePanel.vue';
import WherePanel from '~/features/evolution/components/WherePanel.vue';
import { useEvolution } from '~/features/evolution/composables/useEvolution';
import { PERIODS, longDay } from '~/features/evolution/utils/evolution';

const { tab, period, time, projects, focus, tasks, until } = useEvolution();

const TABS = [
  { value: 'time', label: 'Tempo' },
  { value: 'focus', label: 'Foco' },
  { value: 'tasks', label: 'Tarefas' },
] as const;

/** Recorte da prateleira de poções da Taverna: `Shop-expandido.webp`, caixa (0, 575, 1345, 1135), qualidade 84. */
const ART = '/imagens/evolution/oficina.webp';

/** Runas entalhadas na viga: só enfeite. */
const RUNES = [
  'M-4 8V-8L4-3L-4 1L5 8',
  'M0 8V0M0 0L-5-4L0-8L5-4Z',
  'M0-8V8M0-4L5 0L0 4',
  'M5-8L-4 0L5 8',
  'M-5 8V-8M5 8V-8M-5-3L5 3',
  'M0-8V8M0-8L6-3M0-2L6 3',
  'M4-8L-3-1L4 1L-3 8',
  'M-4 8V-8L5-2V8',
  'M-5-8L5 8M5-8L-5 8',
  'M0-8V8M-5-4L0-8L5-4',
];
const runesId = useId();
const spot = (i: number) => `translate(${17 + i * 34} 13)`;
</script>

<style>
/* o Vuetify deixa a barra de rolagem do documento sempre à vista; aqui quem rola é a página, e seriam duas */
html:has(.evolution) {
  overflow: hidden;
}
</style>

<style scoped>
.evolution {
  position: fixed;
  inset: 0 0 var(--phone-bar);
  overflow: hidden auto;
  background:
    linear-gradient(#170d08d9, #170d08d9) local,
    url(/imagens/phone/plank.webp) local 0 0 / 360px,
    #1c110b;
  color: #f5ecd6;
  color-scheme: dark;
  font: 1rem/1.5 var(--font-guild-body);
}

.head,
.controls,
main {
  box-sizing: border-box;
  width: 100%;
  max-width: 1180px;
  margin-inline: auto;
  padding-inline: 16px;
}

/* ao rolar sobra só uma faixa do topo, onde fica a barra das salas: ela não passa por cima dos gráficos */
.top {
  --top-h: 330px;
  position: sticky;
  top: calc(74px - var(--top-h));
  z-index: 5;
  display: flex;
  flex-direction: column;
  height: var(--top-h);
  overflow: hidden;
  background: #1a1417;
}

.top::after {
  content: '';
  position: absolute;
  inset: 0 0 30px;
  background:
    linear-gradient(90deg, #1a1417 36%, #1a1417b0 48%, transparent 66%),
    linear-gradient(transparent 70%, #1a1417cc);
}

.art {
  position: absolute;
  top: 50%;
  right: 0;
  width: max(64%, 790px);
  transform: translateY(-50%);
}

.art img {
  display: block;
  width: 100%;
}

/* o calor fica só em volta das duas chamas pintadas */
.glow {
  position: absolute;
  width: 15%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(#ffd98a88, #ff9a3c33 40%, transparent 68%);
  translate: -50% -50%;
  /* sem trava de prefers-reduced-motion, como as chamas das salas */
  animation: flicker 2.7s ease-in-out infinite alternate;
}

.glow + .glow {
  animation-duration: 3.4s;
}

@keyframes flicker {
  0% {
    opacity: 0.55;
    scale: 0.92;
  }
  35% {
    opacity: 0.95;
    scale: 1.04;
  }
  60% {
    opacity: 0.7;
    scale: 0.97;
  }
  100% {
    opacity: 1;
    scale: 1.08;
  }
}

.head {
  position: relative;
  z-index: 1;
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
  padding-top: 40px;
}

h1 {
  color: #ffe9bd;
  font: 400 3.4rem/1.05 var(--font-guild-title);
  text-shadow: 0 2px 8px #000;
}

.head p {
  max-width: 22em;
  color: #eadfce;
  text-shadow: 0 1px 5px #000;
}

.beam {
  position: relative;
  z-index: 1;
  flex: none;
  box-sizing: border-box;
  display: block;
  width: 100%;
  height: 30px;
  border-block: 2px solid #140b06;
  background:
    linear-gradient(#0000004d, #0000 30% 70%, #0008),
    url(/imagens/phone/plank.webp) 0 40% / 300px;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  align-items: center;
  padding-top: 16px;
  color: #e6d6b8;
  font-size: 0.875rem;
}

main {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
  /* embaixo, a folga dos botões fixos (Foco, Descarga) */
  padding-block: 16px 90px;
}

.wide {
  grid-column: 1 / -1;
}

/* celular: a arte em cima e o título embaixo dela, sem faixa presa */
html.is-phone .top {
  --top-h: 260px;
  position: relative;
  top: 0;
}

html.is-phone .top::after {
  background: linear-gradient(transparent 30%, #1a1417d0 66%, #1a1417);
}

html.is-phone .art {
  top: 0;
  right: clamp(-60px, 100% - 700px, 0px);
  width: max(100%, 700px);
  transform: none;
}

html.is-phone .head {
  justify-content: flex-end;
  padding-bottom: 14px;
}

html.is-phone h1 {
  font-size: 2.75rem;
}

html.is-phone .tabs {
  display: flex;
  width: 100%;
}

html.is-phone .tabs :deep(button) {
  flex: 1;
  padding: 0 4px;
}

html.is-phone main {
  grid-template-columns: minmax(0, 1fr);
  padding-bottom: 44px;
}

html.is-phone :is(main, .controls, .head) {
  padding-inline: 14px;
}

@media (max-height: 500px) {
  html.is-phone .top {
    --top-h: 170px;
  }

  html.is-phone .head {
    padding-top: 0;
  }

  html.is-phone .head p {
    max-width: none;
  }
}
</style>
