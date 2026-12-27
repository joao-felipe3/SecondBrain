<!--
  Faixa compacta do Herói e ações rápidas de 1 toque no topo do Saguão mobile. Não usa `.ph-card` para manter o
  cartão de próximo passo como o primeiro `.ph-card` do Saguão (contrato dos testes).
-->
<template>
  <section class="hall-hero" aria-label="Resumo do aventureiro">
    <button
      v-if="gameOn"
      type="button"
      class="hero-strip"
      aria-label="Abrir ficha do herói"
      @click="player.openSheet()"
    >
      <span class="hero-crest" aria-hidden="true">
        <small>Nv.</small>
        <strong>{{ heroLevel }}</strong>
      </span>

      <span class="hero-bars">
        <span class="hero-top">
          <span class="hero-class">{{ heroClass }}</span>
          <span class="hero-stats">
            <span class="hero-pill is-coin">
              <PhoneIcon name="coin" :size="13" />
              {{ coins }}
            </span>
            <span class="hero-pill is-streak">
              <PhoneIcon name="flame" :size="13" />
              {{ streak }}d
            </span>
          </span>
        </span>

        <span class="hero-meter-row">
          <span class="hero-meter-label">HP</span>
          <span class="hero-meter" aria-hidden="true">
            <span class="hero-meter-fill is-hp" :style="{ width: `${hpPercent}%` }" />
          </span>
          <span class="hero-meter-val">{{ hp }}/{{ maxHp }}</span>
        </span>

        <span class="hero-meter-row">
          <span class="hero-meter-label">XP</span>
          <span class="hero-meter" aria-hidden="true">
            <span class="hero-meter-fill is-xp" :style="{ width: `${xpPercent}%` }" />
          </span>
          <span class="hero-meter-val">{{ xpPercent }}%</span>
        </span>
      </span>

      <span v-if="alerts" class="hero-badge" aria-label="Alertas não lidos">{{ alerts }}</span>
    </button>

    <button
      v-else
      type="button"
      class="hero-strip is-simple"
      aria-label="Abrir como estou"
      @click="player.openSheet()"
    >
      <PhoneIcon name="hero" :size="20" class="hero-simple-icon" />
      <span class="hero-class">Como estou</span>
      <span v-if="alerts" class="hero-badge">{{ alerts }}</span>
    </button>

    <div class="hero-quick-actions">
      <NuxtLink to="/tasks?new=1" class="hero-quick-btn is-new">
        <PhoneIcon name="plus" :size="15" tone="light" />
        <span>Missão</span>
      </NuxtLink>
      <button
        v-if="brainDump.isEnabled.value"
        type="button"
        class="hero-quick-btn"
        @click="brainDump.toggleOpen(true)"
      >
        <PhoneIcon name="brain" :size="15" />
        <span>Capturar</span>
      </button>
      <button type="button" class="hero-quick-btn" @click="openSearch()">
        <PhoneIcon name="search" :size="15" />
        <span>Buscar</span>
      </button>
      <button
        v-if="monitoring.isEnabled.value"
        type="button"
        class="hero-quick-btn"
        :class="{ 'is-paused': monitoring.isPaused.value }"
        :aria-label="vigilAriaLabel"
        @click="monitoring.openDrawer()"
      >
        <span class="vigil-dot" :class="vigilDotClass" aria-hidden="true" />
        <PhoneIcon name="vigil" :size="15" />
        <span>Vigília</span>
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import PhoneIcon from '~/components/phone/PhoneIcon.vue';
import { openSearch } from '~/composables/ui/useSearchPalette';
import { useBrainDump } from '~/composables/useBrainDump';
import { useCharacter } from '~/composables/useCharacter';
import { useGameOn } from '~/composables/useGameSwitch';
import { useMonitoring } from '~/composables/useMonitoring';
import { levelPercent } from '~/composables/utils/character';
import { useAlertsStore } from '~/stores/alerts';
import { usePlayerStore } from '~/stores/player';

const player = usePlayerStore();
const { snapshot, ensureCharacter } = useCharacter();
const gameOn = useGameOn();
const alertsStore = useAlertsStore();
const brainDump = useBrainDump();
const monitoring = useMonitoring();

const alerts = computed(() => alertsStore.unreadCount);
const vigilDotClass = computed(() => {
  if (monitoring.isPaused.value) return 'is-paused';
  if (monitoring.promptDue.value) return 'is-due';
  return 'is-active';
});
const vigilAriaLabel = computed(() => {
  if (monitoring.isPaused.value) return 'Vigília pausada — abrir configurações';
  if (monitoring.promptDue.value) return 'Vigília aguardando check-in';
  return 'Vigília ativa — abrir configurações';
});
const heroLevel = computed(() => snapshot.value?.level ?? player.level ?? 1);
const heroClass = computed(() => snapshot.value?.class?.name ?? 'Aventureiro');
const coins = computed(() => snapshot.value?.coins ?? 0);
const streak = computed(() => snapshot.value?.streak?.current ?? 0);
const maxHp = computed(() => Math.max(1, snapshot.value?.maxHp ?? 100));
const hp = computed(() => Math.max(0, Math.min(maxHp.value, snapshot.value?.hp ?? maxHp.value)));
const hpPercent = computed(() => Math.round((hp.value / maxHp.value) * 100));
const xpPercent = computed(() => {
  if (snapshot.value && snapshot.value.xpForNextLevel > 0) return levelPercent(snapshot.value);
  return player.xpForNext > 0
    ? Math.min(100, Math.max(0, Math.round((player.xp / player.xpForNext) * 100)))
    : 0;
});

onMounted(() => {
  void ensureCharacter();
});
</script>

<style scoped src="./PhoneHeroBanner.css"></style>
