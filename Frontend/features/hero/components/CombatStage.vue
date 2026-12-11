<template>
  <div class="combat-stage">
    <div class="stage-bar">
      <span class="fsm-badge" :class="`is-${combat.state.toLowerCase()}`">{{ combat.state }}</span>
      <span v-if="combat.dps > 0" class="dps-pill">{{ combat.dps }} DPS</span>
      <span v-if="combat.lastCriticalStrike" class="crit-pill">
        ⚡ CRÍTICO −{{ combat.lastCriticalStrike.damage }} HP
      </span>
      <button type="button" class="minimal-toggle" @click="minimal = !minimal">
        {{ minimal ? 'Mostrar arena' : 'Modo minimalista' }}
      </button>
    </div>

    <div v-if="!minimal" class="stage-arena">
      <div class="fighter hero-side">
        <ActionSpritePlayer
          manifest-url="/sprites/synthetic/hero/manifest.json"
          :action="heroPose.action"
          :pending-art="heroPose.pendingArt"
          :size="84"
        />
        <span class="fighter-label">Herói</span>
      </div>

      <div class="vs-divider" aria-hidden="true">⚔️</div>

      <div class="fighter enemy-side">
        <ActionSpritePlayer
          :manifest-url="monsterProfile.manifestUrl"
          :action="monsterAction"
          fallback-mode="emoji"
          :fallback-emoji="monsterProfile.emoji"
          :size="84"
        />
        <span class="fighter-label">{{ combat.entity?.narrativeTitle || monsterProfile.label }}</span>
      </div>
    </div>

    <p v-if="combat.gateReasons.length" class="gate-note">
      🔒 Chefe protegido: {{ combat.gateReasons.join(' · ') }}
    </p>

    <div v-if="combat.entity" class="boss-hp-wrap">
      <div class="boss-hp-meta">
        <span>{{ combat.entity.narrativeTitle }}</span>
        <strong>{{ combat.entity.currentHp }} / {{ combat.entity.maxHp }} HP</strong>
      </div>
      <div class="boss-hp-track">
        <div class="boss-hp-fill" :style="{ width: `${combat.bossHpPercent}%` }" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import ActionSpritePlayer from '~/features/hero/components/ActionSpritePlayer.vue';
import { actorForCombat, type CombatState } from '~/features/hero/composables/heroActor';
import {
  MONSTER_ACTORS,
  monsterActionForCombat,
  type MonsterType,
} from '~/features/hero/composables/monsterActors';
import { useCombatSocket } from '~/composables/useCombatSocket';
import { useCombatStore } from '~/stores/combat';

const combat = useCombatStore();
const minimal = ref(false);

// ouve o servidor (dano, crítico, interrupção) e recupera o combate em andamento depois de recarregar a página
onMounted(() => {
  const socket = useCombatSocket();
  socket.connect();
  void socket.refreshState().catch(() => undefined);
});

const fsmState = computed<CombatState>(() => combat.state);
const heroPose = computed(() => actorForCombat(fsmState.value));
const monsterType = computed<MonsterType>(() => {
  const t = combat.entity?.monsterType;
  if (t === 'goblin' || t === 'slime' || t === 'golem' || t === 'boss') return t;
  return 'goblin';
});
const monsterProfile = computed(() => MONSTER_ACTORS[monsterType.value]);
const monsterAction = computed(() => monsterActionForCombat(monsterType.value, fsmState.value));
</script>

<style scoped>
.combat-stage {
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid rgba(217, 179, 108, 0.25);
  background: rgba(18, 14, 12, 0.65);
  width: min(100%, 420px);
}
.stage-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 0.72rem;
}
.fsm-badge {
  padding: 2px 7px;
  border-radius: 6px;
  font-weight: 700;
  background: rgba(148, 163, 184, 0.2);
}
.fsm-badge.is-flow_state {
  background: rgba(245, 158, 11, 0.25);
  color: #fcd34d;
}
.fsm-badge.is-interrupted {
  background: rgba(239, 68, 68, 0.25);
  color: #fca5a5;
}
.crit-pill {
  color: #fde047;
  font-weight: 700;
}
.minimal-toggle {
  margin-left: auto;
  font-size: 0.7rem;
  opacity: 0.8;
  text-decoration: underline;
}
.stage-arena {
  display: flex;
  align-items: center;
  justify-content: space-around;
  margin-top: 8px;
}
.fighter {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.fighter-label {
  font-size: 0.72rem;
  opacity: 0.88;
}
.gate-note {
  margin: 8px 0 0;
  font-size: 0.72rem;
  color: #fcd34d;
}
.boss-hp-wrap {
  margin-top: 8px;
}
.boss-hp-meta {
  display: flex;
  justify-content: space-between;
  font-size: 0.72rem;
  margin-bottom: 3px;
}
.boss-hp-track {
  height: 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  overflow: hidden;
}
.boss-hp-fill {
  height: 100%;
  background: linear-gradient(90deg, #dc2626, #f59e0b);
  transition: width 0.25s ease;
}
</style>
