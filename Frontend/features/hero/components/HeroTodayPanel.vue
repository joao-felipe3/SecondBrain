<template>
  <!-- Aba Hoje: responder como estou e ver o que o dia pede. Com o jogo desligado, ficam só as perguntas da pessoa. -->
  <div class="today">
    <DayEnergyCard />
    <section aria-labelledby="hero-checkin-title">
      <div class="section-head">
        <h3 id="hero-checkin-title" class="section-title">Como você está agora?</h3>
      </div>
      <EnergyCheckin />
      <StressCheckin />
      <HeroMoodCheckin />
    </section>
    <template v-if="gameOn">
      <HeroDayNotices />
      <HeroMissions />
    </template>
    <button v-else type="button" class="btn pause" @click="openRecovery">
      🌬️ Fazer uma pausa guiada
    </button>
  </div>
</template>

<script setup lang="ts">
import DayEnergyCard from '~/features/hero/components/DayEnergyCard.vue';
import EnergyCheckin from '~/features/hero/components/EnergyCheckin.vue';
import HeroDayNotices from '~/features/hero/components/HeroDayNotices.vue';
import HeroMissions from '~/features/hero/components/HeroMissions.vue';
import HeroMoodCheckin from '~/features/hero/components/HeroMoodCheckin.vue';
import StressCheckin from '~/features/hero/components/StressCheckin.vue';
import { useGameOn } from '~/composables/useGameSwitch';
import { useRecovery } from '~/composables/useRecovery';

const gameOn = useGameOn();
const { open: openRecovery } = useRecovery();
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped>
.today > :deep(* + *) {
  margin-top: 1.2rem;
}

.pause {
  min-height: 2.5rem;
  padding-inline: 1.2rem;
}

html.is-phone .today > :deep(* + *) {
  margin-top: 1.6rem;
}
</style>
