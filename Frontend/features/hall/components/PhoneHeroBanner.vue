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
      <button
        v-if="brainDump.isEnabled.value"
        type="button"
        class="hero-quick-btn"
        @click="brainDump.toggleOpen(true)"
      >
        <PhoneIcon name="brain" :size="16" />
        <span>Capturar</span>
      </button>
      <button type="button" class="hero-quick-btn" @click="openSearch()">
        <PhoneIcon name="search" :size="16" />
        <span>Buscar</span>
      </button>
      <button
        v-if="monitoring.isEnabled.value"
        type="button"
        class="hero-quick-btn"
        :class="{ 'is-paused': monitoring.isPaused.value }"
        @click="monitoring.openDrawer()"
      >
        <PhoneIcon name="vigil" :size="16" />
        <span>{{ monitoring.isPaused.value ? 'Vigília off' : 'Vigília' }}</span>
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

<style scoped>
.hall-hero {
  display: grid;
  gap: 8px;
  margin-bottom: 12px;
}

.hero-strip {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 76px;
  padding: 10px 12px;
  border: 1.5px solid rgba(204, 156, 84, 0.52);
  border-radius: 12px;
  background: linear-gradient(180deg, rgba(64, 39, 23, 0.94) 0%, rgba(36, 21, 12, 0.96) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 228, 176, 0.18),
    0 5px 14px rgba(0, 0, 0, 0.42);
  color: #f6e7c8;
  text-align: left;
  transition:
    transform 0.1s ease,
    border-color 0.15s ease;
}

.hero-strip:active {
  transform: translateY(1px);
  border-color: rgba(244, 206, 130, 0.8);
}

.hero-strip.is-simple {
  min-height: 52px;
}

.hero-simple-icon {
  color: #f2c97d;
}

.hero-crest {
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 50px;
  height: 54px;
  border: 1.5px solid #e2b468;
  border-radius: 10px 10px 22px 22px;
  background: radial-gradient(circle at 35% 25%, #9f3220, #5e1309);
  box-shadow:
    inset 0 1px 0 rgba(255, 232, 185, 0.3),
    0 3px 8px rgba(0, 0, 0, 0.45);
  color: #fff2d4;
  line-height: 1;
}

.hero-crest small {
  font: 600 0.62rem/1 var(--font-guild-body);
  letter-spacing: 0.04em;
  opacity: 0.86;
}

.hero-crest strong {
  font: 700 1.2rem/1.1 var(--font-guild-title);
}

.hero-bars {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 5px;
}

.hero-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.hero-class {
  overflow: hidden;
  color: #ffe3a3;
  font: 600 0.94rem/1.15 var(--font-guild-title);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hero-stats {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.hero-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(15, 8, 4, 0.55);
  font: 600 0.74rem/1.2 var(--font-guild-body);
  font-variant-numeric: tabular-nums;
}

.hero-pill.is-coin {
  color: #ffd97d;
}

.hero-pill.is-streak {
  color: #ffab6e;
}

.hero-meter-row {
  display: grid;
  grid-template-columns: 20px minmax(0, 1fr) 46px;
  align-items: center;
  gap: 6px;
}

.hero-meter-label {
  color: #d6bc8e;
  font: 700 0.68rem/1 var(--font-guild-body);
  letter-spacing: 0.04em;
}

.hero-meter {
  height: 7px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(12, 6, 3, 0.72);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.65);
}

.hero-meter-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
}

.hero-meter-fill.is-hp {
  background: linear-gradient(90deg, #b82c1d, #e05e4d);
}

.hero-meter-fill.is-xp {
  background: linear-gradient(90deg, #c79332, #f2d079);
}

.hero-meter-val {
  color: #ead7b4;
  font: 500 0.72rem/1 var(--font-guild-body);
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.hero-badge {
  position: absolute;
  top: -5px;
  right: -4px;
  min-width: 20px;
  padding: 0 5px;
  border-radius: 999px;
  background: #a52828;
  box-shadow: 0 0 0 2px #24140b;
  color: #fff6da;
  font: 700 0.72rem/20px var(--font-guild-body);
  text-align: center;
}

.hero-quick-actions {
  display: flex;
  gap: 8px;
}

.hero-quick-btn {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  padding: 0 10px;
  border: 1px solid rgba(198, 150, 82, 0.38);
  border-radius: 9px;
  background: rgba(45, 27, 16, 0.88);
  color: #f3e2be;
  font: 600 0.82rem/1.1 var(--font-guild-body);
  transition: border-color 0.14s ease;
}

.hero-quick-btn :deep(svg) {
  color: #f2c97d;
}

.hero-quick-btn.is-paused {
  border-style: dashed;
  color: #cbd5e1;
}

.hero-quick-btn.is-paused :deep(svg) {
  color: #94a3b8;
}

.hero-strip:focus-visible,
.hero-quick-btn:focus-visible {
  outline: 2px solid #ffd98a;
  outline-offset: 2px;
}
</style>
