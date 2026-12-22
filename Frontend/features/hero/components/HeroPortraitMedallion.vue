<template>
  <button
    type="button"
    class="hero-medallion"
    :title="`${tier.name} · nível ${player.level} · ${player.xp}/${player.xpForNext} XP${nudge ? ' · Como está o dia?' : ''}`"
    :aria-label="`Abrir ficha do herói: ${tier.name}, nível ${player.level}${wound === 'none' ? '' : `, ${WOUND_LABELS[wound].toLowerCase()}`}${tired ? ', cansado' : ''}${nudge ? '. Sem check-in de humor hoje' : ''}`"
    @click="player.openSheet()"
  >
    <span class="medallion-face">
      <HeroAvatar
        crop="portrait"
        :level="player.level"
        :equipped="player.equipped"
        :mood="player.mood"
        :wound="wound"
        :tired="tired"
        :level-up="player.leveledUpTo !== null"
        @level-up-done="player.clearLevelUp()"
      />
    </span>

    <!-- anel de XP do nível atual -->
    <svg class="medallion-ring" viewBox="0 0 40 40" aria-hidden="true">
      <circle class="ring-track" cx="20" cy="20" :r="RADIUS" />
      <circle
        class="ring-fill"
        cx="20"
        cy="20"
        :r="RADIUS"
        :stroke-dasharray="CIRCUMFERENCE"
        :stroke-dashoffset="CIRCUMFERENCE * (1 - progress)"
      />
    </svg>

    <span class="medallion-level" aria-hidden="true">{{ player.level }}</span>

    <!-- sem check-in de humor hoje: um lembrete discreto; a ficha tem o "Como foi agora?" -->
    <span v-if="nudge" class="medallion-nudge" aria-hidden="true">?</span>
  </button>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import HeroAvatar from '~/features/hero/components/HeroAvatar.vue';
import { levelProgress, tierForLevel } from '~/features/hero/composables/useHeroAvatar';
import { useHeroTired, useHeroWound } from '~/features/hero/composables/useHeroWound';
import { WOUND_LABELS } from '~/composables/utils/character';
import { usePlayerStore } from '~/stores/player';

const RADIUS = 18;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const player = usePlayerStore();
const route = useRoute();
const wound = useHeroWound();
const tired = useHeroTired();

const tier = computed(() => tierForLevel(player.level));
const progress = computed(() => levelProgress(player.xp, player.xpForNext));
// só com o servidor conhecido: sem ele não há histórico de check-in para cobrar
const nudge = computed(() => player.synced && !player.checkedInToday);

// a query só chega depois da navegação inicial (como no ?sceneDebug= do GuildSceneSpace): observa em vez de ler uma vez
watch(
  () => route.query,
  (query) => player.applyDebugQuery(query),
  { immediate: true },
);
</script>

<style scoped>
.hero-medallion {
  --size: 3.25rem;
  position: relative;
  flex-shrink: 0;
  width: var(--size);
  height: var(--size);
  padding: 0;
  border: none;
  border-radius: 50%;
  background: none;
  cursor: pointer;
  transition: transform 0.2s ease;
  -webkit-tap-highlight-color: transparent;
}

.hero-medallion:hover {
  transform: scale(1.06);
}

.hero-medallion:focus-visible {
  outline: 2px solid var(--guild-gold-glow, hsl(45, 100%, 55%));
  outline-offset: 3px;
}

/* moldura de bronze em volta do rosto */
.medallion-face {
  position: absolute;
  inset: 4px;
  overflow: hidden;
  border-radius: 50%;
  border: 2px solid hsl(32, 55%, 30%);
  box-shadow:
    inset 0 0 6px rgba(0, 0, 0, 0.6),
    0 0 0 1px hsl(38, 60%, 62%),
    0 2px 6px rgba(0, 0, 0, 0.55);
}

.medallion-face :deep(.hero-avatar) {
  width: 100%;
  height: 100%;
}

.medallion-ring {
  position: absolute;
  inset: 0;
  transform: rotate(-90deg);
  pointer-events: none;
}

.ring-track,
.ring-fill {
  fill: none;
  stroke-width: 3;
}

.ring-track {
  stroke: hsla(25, 40%, 18%, 0.55);
}

.ring-fill {
  stroke: hsl(43, 88%, 52%);
  stroke-linecap: round;
  filter: drop-shadow(0 0 2px hsla(43, 100%, 60%, 0.8));
  transition: stroke-dashoffset 0.6s ease;
}

/* nível num selo de cera dourado */
.medallion-level {
  position: absolute;
  right: -4px;
  bottom: -3px;
  min-width: 1.3rem;
  height: 1.3rem;
  padding: 0 0.2rem;
  display: grid;
  place-items: center;
  border-radius: 999px;
  font-family: var(--font-guild-title, serif);
  font-size: 0.72rem;
  font-weight: 700;
  line-height: 1;
  color: hsl(30, 60%, 14%);
  background: radial-gradient(
    circle at 35% 30%,
    hsl(46, 95%, 72%) 0%,
    var(--guild-wax-gold, hsl(42, 80%, 48%)) 60%,
    hsl(36, 75%, 32%) 100%
  );
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.5),
    0 1px 3px rgba(0, 0, 0, 0.6);
}

.medallion-nudge {
  position: absolute;
  top: -3px;
  left: -3px;
  width: 1.05rem;
  height: 1.05rem;
  display: grid;
  place-items: center;
  border-radius: 50%;
  font-family: var(--font-guild-title, serif);
  font-size: 0.68rem;
  font-weight: 700;
  line-height: 1;
  color: #fef2f2;
  background: radial-gradient(
    circle at 35% 30%,
    hsl(0, 70%, 62%) 0%,
    hsl(0, 65%, 40%) 70%,
    hsl(0, 60%, 28%) 100%
  );
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.4),
    0 1px 3px rgba(0, 0, 0, 0.6);
  animation: nudge-pulse 2.4s ease-in-out infinite;
}

@keyframes nudge-pulse {
  0%,
  100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.15);
  }
}

@media (max-width: 640px), (orientation: portrait) {
  .hero-medallion {
    --size: 2.5rem;
  }
  .medallion-level {
    min-width: 1.1rem;
    height: 1.1rem;
    font-size: 0.62rem;
  }
}

@media (max-height: 500px) and (orientation: landscape) {
  .hero-medallion {
    --size: 2.2rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .hero-medallion,
  .ring-fill {
    transition: none;
  }
  .medallion-nudge {
    animation: none;
  }
}
</style>
