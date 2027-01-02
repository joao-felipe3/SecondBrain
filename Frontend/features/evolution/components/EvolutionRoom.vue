<!--
  Evolução: a oficina do alquimista, onde a pessoa olha para trás. Os gráficos do que ela já registrou (Fase 17,
  item 3) e o que morava na gaveta do Gabinete do Dia (ADR-038). Só a compara com o próprio passado: sem nota, moeda
  nem sequência.
-->
<template>
  <div class="evolution">
    <!-- só depois de saber se é celular, para não montar a tela errada antes da certa -->
    <component :is="isPhone ? EvolutionPhone : EvolutionStage" v-if="isPhone !== null" v-model="tab">
      <template v-if="hasControls" #controls>
        <template v-if="hasPeriod">
          <EvolutionSwitch v-model="period" label="Período" :options="PERIODS" />
          <!-- a linha já ocupa o lugar antes da data chegar: sem isto os painéis pulam -->
          <span>{{ until ? `Semanas completas, até ${longDay(until)}` : '\u00a0' }}</span>
        </template>
        <MonthPager v-else :view="month.data.value!" @pick="askedMonth = $event" />
      </template>

      <main>
        <template v-if="tab === 'time'">
          <TimePanel :view="time.data.value" :state="time.state.value" @retry="time.load">
            <!-- no celular o período mora no painel; a data vai na fita sob a média -->
            <template v-if="isPhone" #head>
              <EvolutionSwitch v-model="period" label="Período" :options="PERIODS" />
            </template>
          </TimePanel>
          <WherePanel :view="time.data.value" :state="time.state.value" @retry="time.load" />
          <ProjectsPanel
            :view="projects.data.value"
            :state="projects.state.value"
            @retry="projects.load"
          />
        </template>
        <MonthPanels
          v-else-if="tab === 'month'"
          :view="month.data.value"
          :state="month.state.value"
          @retry="month.load"
        />
        <template v-else-if="tab === 'focus'">
          <FocusPanels :view="focus.data.value" :state="focus.state.value" @retry="focus.load" />
          <GuardianWeekPanels v-if="isEnabled" />
        </template>
        <template v-else-if="tab === 'tasks'">
          <HabitsPanel />
          <TasksPanels :view="tasks.data.value" :state="tasks.state.value" @retry="tasks.load" />
          <BiasPanel />
          <FlowLevelingPanel />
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
          <CheckinPanel v-if="isEnabled" />
          <PortraitSection />
        </template>
        <TrainingLog v-else />
        <LearningPanel :items="learning" />
      </main>
    </component>
    <ChartTip />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useMonitoring } from '~/composables/useMonitoring';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import BiasPanel from '~/features/evolution/components/BiasPanel.vue';
import ChartTip from '~/features/evolution/components/ChartTip.vue';
import EvolutionPhone from '~/features/evolution/components/EvolutionPhone.vue';
import EvolutionStage from '~/features/evolution/components/EvolutionStage.vue';
import EvolutionSwitch from '~/features/evolution/components/EvolutionSwitch.vue';
import FlowPanel from '~/features/evolution/components/FlowPanel.vue';
import FocusPanels from '~/features/evolution/components/FocusPanels.vue';
import HabitsPanel from '~/features/evolution/components/HabitsPanel.vue';
import HelpPanel from '~/features/evolution/components/HelpPanel.vue';
import LearningPanel from '~/features/evolution/components/LearningPanel.vue';
import MonthPager from '~/features/evolution/components/MonthPager.vue';
import MonthPanels from '~/features/evolution/components/MonthPanels.vue';
import ProjectsPanel from '~/features/evolution/components/ProjectsPanel.vue';
import TasksPanels from '~/features/evolution/components/TasksPanels.vue';
import TimePanel from '~/features/evolution/components/TimePanel.vue';
import WherePanel from '~/features/evolution/components/WherePanel.vue';
import { useEvolution } from '~/features/evolution/composables/useEvolution';
import { provideLearning } from '~/features/evolution/composables/useLearning';
import { PERIODS, longDay } from '~/features/evolution/utils/evolution';
import TrainingLog from '~/features/journal/components/TrainingLog.vue';
import CyclePlanPanel from '~/features/mirror/components/CyclePlanPanel.vue';
import FlowLevelingPanel from '~/features/mirror/components/FlowLevelingPanel.vue';
import LoadPanel from '~/features/mirror/components/LoadPanel.vue';
import PatternsPanel from '~/features/mirror/components/PatternsPanel.vue';
import PortraitSection from '~/features/mirror/components/PortraitSection.vue';
import TechniquesSection from '~/features/mirror/components/TechniquesSection.vue';
import CheckinPanel from '~/features/monitoring/components/CheckinPanel.vue';
import GuardianWeekPanels from '~/features/monitoring/components/GuardianWeekPanels.vue';

const { isPhone } = usePhoneLayout();
/** Só no celular os gráficos sem dados se juntam num painel. */
const learning = provideLearning(() => isPhone.value === true);
/** A Vigília ligada: sem ela, não há Guardião nem check-in para mostrar. */
const { isEnabled } = useMonitoring();
const { tab, period, askedMonth, month, time, projects, focus, tasks, until } = useEvolution();
/** As outras visões mostram o de agora, sem período. */
const hasPeriod = computed(() => ['time', 'focus', 'tasks'].includes(tab.value));
/** No celular a aba Tempo leva o período dentro do painel. */
const hasControls = computed(() =>
  hasPeriod.value
    ? !(isPhone.value && tab.value === 'time')
    : tab.value === 'month' && !!month.data.value,
);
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

html.is-phone main {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
  /* a folga lateral guarda as cantoneiras dos painéis */
  padding: 16px 14px 44px;
}
</style>
