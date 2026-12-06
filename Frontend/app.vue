<template>
  <div>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <ClientOnly>
      <GuildRoomNav v-if="!isFocusMode" />
      <NoticeHost />
      <ConfirmHost />
      <SearchPalette />
      <QuickAddDialog />
      <PomodoroWidget />
      <DayPlanDialog />
      <WellbeingLogDialog />
      <WeeklyReviewDialog />
      <ReminderHost />
      <LootOfferDialog />
    </ClientOnly>
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import NoticeHost from '~/components/shared/NoticeHost.vue';
import ConfirmHost from '~/components/shared/ConfirmHost.vue';
import SearchPalette from '~/components/shared/SearchPalette.vue';
import QuickAddDialog from '~/features/planning/components/QuickAddDialog.vue';
import PomodoroWidget from '~/features/pomodoro/components/PomodoroWidget.vue';
import DayPlanDialog from '~/features/planning/components/DayPlanDialog.vue';
import WellbeingLogDialog from '~/features/hero/components/WellbeingLogDialog.vue';
import WeeklyReviewDialog from '~/features/planning/components/WeeklyReviewDialog.vue';
import ReminderHost from '~/components/shared/ReminderHost.vue';
import LootOfferDialog from '~/features/loot/components/LootOfferDialog.vue';
import { useFocusMode } from '~/composables/ui/useFocusMode';
import GuildRoomNav from '~/components/layout/GuildRoomNav.vue';
import { useAppBootstrap } from '~/composables/ui/useAppBootstrap';
import { useCharacter } from '~/composables/useCharacter';

const { isFocusMode } = useFocusMode();

onMounted(() => {
  void useAppBootstrap().runBootstrap();
  // o personagem fica carregado desde o início: assim a subida de nível é avisada em qualquer sala
  void useCharacter().ensureCharacter();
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
