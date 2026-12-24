<!--
  Evolução: a oficina do alquimista, onde a pessoa olha para trás. Os gráficos do que ela já registrou (Fase 17,
  item 3) e o que morava na gaveta do Gabinete do Dia (ADR-038). Só a compara com o próprio passado: sem nota, moeda
  nem sequência.
-->
<template>
  <div class="evolution">
    <!-- só depois de saber se é celular, para não montar a tela errada antes da certa -->
    <component :is="isPhone ? EvolutionPhone : EvolutionStage" v-if="isPhone !== null" v-model="tab">
      <div v-if="hasPeriod" class="controls">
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
        <template v-else-if="tab === 'tasks'">
          <TasksPanels :view="tasks.data.value" :state="tasks.state.value" @retry="tasks.load" />
          <BiasPanel />
          <FlowPanel />
        </template>
        <template v-else-if="tab === 'rhythm'">
          <CyclePlanPanel />
          <LoadPanel />
        </template>
        <template v-else-if="tab === 'me'">
          <PatternsPanel @kept="techniquesSaved += 1" />
          <TechniquesSection :refresh="techniquesSaved" />
          <HelpPanel
            :view="tasks.data.value"
            :state="tasks.state.value"
            :period="period"
            @retry="tasks.load"
          />
          <PortraitSection />
        </template>
        <template v-else>
          <TrainingLog class="wide" />
          <TimelinePanel class="wide" />
        </template>
      </main>
    </component>
    <ChartTip />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import BiasPanel from '~/features/evolution/components/BiasPanel.vue';
import ChartTip from '~/features/evolution/components/ChartTip.vue';
import EvolutionPhone from '~/features/evolution/components/EvolutionPhone.vue';
import EvolutionStage from '~/features/evolution/components/EvolutionStage.vue';
import EvolutionSwitch from '~/features/evolution/components/EvolutionSwitch.vue';
import FlowPanel from '~/features/evolution/components/FlowPanel.vue';
import FocusPanels from '~/features/evolution/components/FocusPanels.vue';
import HelpPanel from '~/features/evolution/components/HelpPanel.vue';
import ProjectsPanel from '~/features/evolution/components/ProjectsPanel.vue';
import TasksPanels from '~/features/evolution/components/TasksPanels.vue';
import TimelinePanel from '~/features/evolution/components/TimelinePanel.vue';
import TimePanel from '~/features/evolution/components/TimePanel.vue';
import WherePanel from '~/features/evolution/components/WherePanel.vue';
import { useEvolution } from '~/features/evolution/composables/useEvolution';
import { PERIODS, longDay } from '~/features/evolution/utils/evolution';
import TrainingLog from '~/features/journal/components/TrainingLog.vue';
import CyclePlanPanel from '~/features/mirror/components/CyclePlanPanel.vue';
import LoadPanel from '~/features/mirror/components/LoadPanel.vue';
import PatternsPanel from '~/features/mirror/components/PatternsPanel.vue';
import PortraitSection from '~/features/mirror/components/PortraitSection.vue';
import TechniquesSection from '~/features/mirror/components/TechniquesSection.vue';

const { isPhone } = usePhoneLayout();
const { tab, period, time, projects, focus, tasks, until } = useEvolution();
/** As outras visões mostram o de agora, sem período. */
const hasPeriod = computed(() => ['time', 'focus', 'tasks'].includes(tab.value));
/** Quantos padrões viraram técnica aqui: a lista ao lado se atualiza. */
const techniquesSaved = ref(0);
</script>

<style>
/* o Vuetify deixa a barra de rolagem do documento sempre à vista; aqui quem rola é a tela, e seriam duas */
html:has(.evolution) {
  overflow: hidden;
}
</style>

<style scoped>
.evolution {
  position: fixed;
  inset: 0 0 var(--phone-bar);
  overflow: hidden;
  background: #1a0f0c;
  color: #f5ecd6;
  color-scheme: dark;
  font: 1rem/1.5 var(--font-guild-body);
}

.controls {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  align-items: center;
  padding: 12px 26px 0;
  color: #e6d6b8;
  font-size: 0.875rem;
}

main {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 40px;
  padding: 6px 26px 26px;
  /* o risco de cima das primeiras perguntas fica para fora */
  overflow: hidden;
}

.wide {
  grid-column: 1 / -1;
}

html.is-phone .controls {
  padding: 10px 14px 0;
}

html.is-phone main {
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
  /* a folga lateral guarda as cantoneiras dos painéis */
  padding: 16px 14px 44px;
}
</style>
