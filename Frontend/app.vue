<template>
  <div>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <ClientOnly>
      <!-- pede a senha quando a sessão falta ou vence; a página continua montada por baixo -->
      <LoginGate />
      <CityMapAccess />
      <GuildRoomNav v-if="!isFocusMode" />
      <PhoneBar v-if="isPhone && !isFocusMode" />
      <NoticeHost />
      <ConnectionPill />
      <TestEnvironmentTab />
      <ConfirmHost />
      <SearchPalette />
      <TourGuide />
      <PomodoroWidget />
      <OtherTimerLine v-if="!isFocusMode" />
      <WellbeingLogDialog />
      <WeeklyReviewDialog />
      <TaskArchiveDialog />
      <DueItemsDialog />
      <NotesDialog />
      <ReminderHost />
      <AbsenceRibbon v-if="!isFocusMode" />
      <ComebackDialog v-if="!isFocusMode" />
      <LootOfferDialog />
      <RogueliteRetreatNotice />
      <SentinelPill v-if="!isFocusMode" />
      <BrainDumpDrawer v-if="!isFocusMode" />
      <!-- os dois cartões usam o mesmo canto: o aviso dos vitais vem antes do da Vigília (ADR-023) -->
      <GentleInterventionCard v-if="!isFocusMode && !vitalFirst" />
      <!-- no modo foco ele só aparece na hora da pausa -->
      <VitalAlertCard :focus-mode="isFocusMode" />
      <RecoveryDialog />
      <EffortPromptCard v-if="!isFocusMode" />
      <SessionQualityCard v-if="!isFocusMode" />
      <VigilTowerDrawer v-if="!isFocusMode" />
      <!-- a ficha do herói e o inventário abrem de qualquer sala (botão na barra, tecla C, medalhão do saguão) -->
      <HeroCharacterSheet />
      <!-- as configurações (avisos, foco, planejamento, jogo) também são globais: abrem pela ficha -->
      <SettingsDialog global :user-id="userId" />
      <WhySuggestedDialog />
    </ClientOnly>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import LoginGate from '~/features/session/components/LoginGate.vue';
import NoticeHost from '~/components/shared/NoticeHost.vue';
import ConnectionPill from '~/components/shared/ConnectionPill.vue';
import TestEnvironmentTab from '~/components/shared/TestEnvironmentTab.vue';
import ConfirmHost from '~/components/shared/ConfirmHost.vue';
import SearchPalette from '~/components/shared/SearchPalette.vue';
import TourGuide from '~/features/tour/components/TourGuide.vue';
import PomodoroWidget from '~/features/pomodoro/components/PomodoroWidget.vue';
import OtherTimerLine from '~/features/pomodoro/components/OtherTimerLine.vue';
import WellbeingLogDialog from '~/features/hero/components/WellbeingLogDialog.vue';
import WeeklyReviewDialog from '~/features/planning/components/WeeklyReviewDialog.vue';
import DueItemsDialog from '~/features/due-items/components/DueItemsDialog.vue';
import NotesDialog from '~/features/notes/components/NotesDialog.vue';
import TaskArchiveDialog from '~/features/tasks/components/modals/TaskArchiveDialog.vue';
import AbsenceRibbon from '~/features/absence/components/AbsenceRibbon.vue';
import ComebackDialog from '~/features/absence/components/ComebackDialog.vue';
import { startAbsence } from '~/features/absence/composables/useAbsence';
import ReminderHost from '~/components/shared/ReminderHost.vue';
import SettingsDialog from '~/features/settings/components/SettingsDialog.vue';
import WhySuggestedDialog from '~/features/settings/components/WhySuggestedDialog.vue';
import { getUserId } from '~/composables/utils/userId';
import HeroCharacterSheet from '~/features/hero/components/HeroCharacterSheet.vue';
import VitalAlertCard from '~/features/hero/components/VitalAlertCard.vue';
import RecoveryDialog from '~/features/recovery/components/RecoveryDialog.vue';
import EffortPromptCard from '~/features/hero/components/EffortPromptCard.vue';
import SessionQualityCard from '~/features/journal/components/SessionQualityCard.vue';
import LootOfferDialog from '~/features/loot/components/LootOfferDialog.vue';
import RogueliteRetreatNotice from '~/features/rpg/components/RogueliteRetreatNotice.vue';
import SentinelPill from '~/features/monitoring/components/SentinelPill.vue';
import BrainDumpDrawer from '~/features/cognitive/components/BrainDumpDrawer.vue';
import GentleInterventionCard from '~/features/monitoring/components/GentleInterventionCard.vue';
import VigilTowerDrawer from '~/features/monitoring/components/VigilTowerDrawer.vue';
import { useFocusMode } from '~/composables/ui/useFocusMode';
import GuildRoomNav from '~/components/layout/GuildRoomNav.vue';
import PhoneBar from '~/components/phone/PhoneBar.vue';
import CityMapAccess from '~/features/city/components/CityMapAccess.vue';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import { useAppBootstrap } from '~/composables/ui/useAppBootstrap';
import { useCharacter } from '~/composables/useCharacter';
import { useAlertsStore } from '~/stores/alerts';
import { useMonitoring } from '~/composables/useMonitoring';
import { useUltradianBreak } from '~/composables/useRecovery';
import { useRiskAlerts } from '~/composables/useRiskAlerts';
import { useHeroReactions } from '~/features/hero/composables/useHeroReactions';
import { useGuardianFocus } from '~/features/monitoring/composables/useGuardianFocus';
import { useNoticeActions } from '~/features/pomodoro/composables/useNoticeActions';
import { useRunningSession } from '~/features/pomodoro/composables/useRunningSession';
import { useLootDrops } from '~/features/loot/composables/useLootDrops';

const { isFocusMode } = useFocusMode();
const { isPhone } = usePhoneLayout();
const userId = getUserId();
const { interventions } = useMonitoring();
const vitalFirst = computed(() => interventions.value[0]?.origin === 'vitals');
if (import.meta.client) {
  useUltradianBreak();
  useRiskAlerts();
}

onMounted(() => {
  void useAppBootstrap().runBootstrap();
  // o personagem fica carregado desde o início: assim a subida de nível é avisada em qualquer sala
  void useCharacter().ensureCharacter();
  // a contagem de alertas aparece no botão do herói, em qualquer sala
  void useAlertsStore().loadAlerts();
  // o herói reage ao que acontece no app (tarefa feita, nível novo, foco em andamento)
  useHeroReactions();
  useLootDrops();
  useGuardianFocus();
  // o fim do foco e da pausa também avisa com o app fechado e nos outros aparelhos
  useRunningSession();
  useNoticeActions();
  // quem sumiu por uns dias ganha a tela da volta, e a ausência marcada vale desde a primeira conta
  startAbsence();
});
</script>

<style>
/* Fundo escuro e quente das salas: aparece no intervalo da troca de página (a que sai já sumiu e a nova ainda
   não carregou a arte), então não pode ser claro nem uma imagem diferente das cenas. */
html,
body {
  background-color: #1a0f0a;
}

html,
body,
#app {
  height: 100%;
  margin: 0;
}

.guild-fade-enter-active,
.guild-fade-leave-active {
  transition: opacity 0.14s ease;
}

.guild-fade-enter-from,
.guild-fade-leave-to {
  opacity: 0;
}
</style>
