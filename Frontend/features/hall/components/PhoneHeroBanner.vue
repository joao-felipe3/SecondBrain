<!--
  Placa compacta de status do Herói no topo da cena do Saguão mobile, estilo placa de pergaminho e latão entalhado
  com retrato real do aventureiro (tier por nível), barras de HP/XP, moedas e ofensiva. Sem `.ph-card`, mantendo
  a missão em destaque como primeiro `.ph-card` do Saguão.
-->
<template>
  <div class="hall-hero" aria-label="Resumo do aventureiro">
    <button
      v-if="gameOn"
      type="button"
      class="hero-strip"
      aria-label="Abrir ficha do herói"
      @click="player.openSheet()"
    >
      <PhoneHallChromeOrn kind="hud-wing" class="hud-wing is-left" />
      <PhoneHallChromeOrn kind="hud-wing" class="hud-wing is-right" />

      <span class="hero-avatar-wrap" aria-hidden="true">
        <span class="hero-portrait">
          <img :src="avatarSrc" alt="" />
        </span>
        <span class="hero-level-ribbon">Nv. {{ heroLevel }}</span>
      </span>

      <span class="hero-bars">
        <span class="hero-meter-row">
          <span class="hero-meter-label">HP</span>
          <span class="hero-meter" aria-hidden="true">
            <span class="hero-meter-fill is-hp" :style="{ width: `${hpPercent}%` }" />
          </span>
        </span>

        <span class="hero-meter-row">
          <span class="hero-meter-label">XP</span>
          <span class="hero-meter" aria-hidden="true">
            <span class="hero-meter-fill is-xp" :style="{ width: `${xpPercent}%` }" />
          </span>
        </span>
      </span>

      <span class="hero-counters" aria-label="Moedas e ofensiva">
        <span class="hero-stat is-coin">
          <PhoneIcon name="coin" :size="14" tone="amber" />
          <span>{{ coins }}</span>
        </span>
        <span class="hero-stat is-streak">
          <PhoneIcon name="flame" :size="14" tone="amber" />
          <span>{{ streak }}d</span>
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
      <PhoneIcon name="hero" :size="18" tone="amber" />
      <span class="hero-simple-label">Como estou</span>
      <span v-if="alerts" class="hero-badge">{{ alerts }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import PhoneIcon from '~/components/phone/PhoneIcon.vue';
import PhoneHallChromeOrn from '~/features/hall/components/PhoneHallChromeOrn.vue';
import { useCharacter } from '~/composables/useCharacter';
import { useGameOn } from '~/composables/useGameSwitch';
import { levelPercent } from '~/composables/utils/character';
import { tierForLevel } from '~/features/hero/composables/useHeroAvatar';
import { useAlertsStore } from '~/stores/alerts';
import { usePlayerStore } from '~/stores/player';

const player = usePlayerStore();
const { snapshot, ensureCharacter } = useCharacter();
const gameOn = useGameOn();
const alertsStore = useAlertsStore();

const alerts = computed(() => alertsStore.unreadCount);
const heroLevel = computed(() => snapshot.value?.level ?? player.level ?? 1);
const avatarSrc = computed(() => tierForLevel(heroLevel.value).src);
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
