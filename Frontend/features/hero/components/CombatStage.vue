<template>
  <div class="combat-stage">
    <div class="stage-bar">
      <span class="fsm-badge" :class="`is-${combat.state.toLowerCase()}`">{{ combat.state }}</span>
      <span v-if="combat.dps > 0" class="dps-pill">{{ combat.dps }} DPS</span>
      <span v-if="combat.lastCriticalStrike" class="crit-pill">
        ⚡ CRÍTICO −{{ combat.lastCriticalStrike.damage }} HP
      </span>
      <span v-if="unlockedSkills.length" class="skill-pill" :title="unlockedSkillTitles.join(', ')">
        ✨ {{ unlockedSkills.length }} {{ unlockedSkills.length === 1 ? 'habilidade' : 'habilidades' }}
      </span>
      <button
        v-if="canTacticalBreak"
        type="button"
        class="minimal-toggle tactical-btn"
        :disabled="breakingTask"
        @click="runTacticalBreak"
      >
        ⚔️ {{ breakingTask ? 'Decompondo…' : 'Decompor missão' }}
      </button>
      <button type="button" class="minimal-toggle" @click="minimal = !minimal">
        {{ minimal ? 'Mostrar arena' : 'Modo minimalista' }}
      </button>
    </div>

    <p v-if="tacticalSteps.length" class="energy-recovery-hint" role="status">
      ⚔️ Decomposição Tática: {{ tacticalSteps.join(' → ') }}
    </p>
    <p v-else-if="tacticalError" class="energy-recovery-hint" role="alert">⚠️ {{ tacticalError }}</p>

    <p v-if="lowEnergyAlert" class="energy-recovery-hint" role="status">
      ⚡ Energia baixa ({{ combat.energyLevel }}%): considere uma pausa curta ou um Upkeep de
      recuperação.
    </p>

    <div v-if="!minimal" class="stage-arena" :class="{ 'is-shaking': arenaShake }">
      <CombatSceneBackdrop />

      <div class="fighter hero-side" :class="{ 'is-hurt': heroHurt }">
        <span class="ground-shadow" aria-hidden="true" />
        <ActionSpritePlayer
          :manifest-url="HERO_MANIFEST_URL"
          :action="heroAction"
          :pending-art="heroPose.pendingArt"
          :level="player.level"
          :equipped="player.equipped"
          :height="HERO_STAGE_HEIGHT"
          :size="96"
        >
          <!-- sem a arte de ação, entra o retrato do herói (item 54) -->
          <template #fallback>
            <HeroAvatar crop="portrait" :level="player.level" :equipped="player.equipped" />
          </template>
        </ActionSpritePlayer>
      </div>

      <div class="fighter enemy-side" :class="{ 'is-struck': monsterStruck }">
        <span class="ground-shadow" aria-hidden="true" />
        <ActionSpritePlayer
          :manifest-url="monsterProfile.manifestUrl"
          :action="monsterActionNow"
          fallback-mode="emoji"
          :fallback-emoji="monsterProfile.emoji"
          :height="monsterProfile.stageHeight"
          :size="84"
          flip
        />
      </div>

      <TransitionGroup tag="div" name="pop" class="damage-layer" aria-hidden="true">
        <span
          v-for="pop in damagePops"
          :key="pop.id"
          class="damage-pop"
          :class="{ 'is-crit': pop.crit }"
          :style="{ '--drift': `${pop.drift}px` }"
        >
          {{ pop.text }}
        </span>
      </TransitionGroup>

      <span class="fighter-label hero-label">Herói</span>
      <span class="fighter-label enemy-label">{{
        combat.entity?.narrativeTitle || monsterProfile.label
      }}</span>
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
import CombatSceneBackdrop from '~/features/hero/components/CombatSceneBackdrop.vue';
import HeroAvatar from '~/features/hero/components/HeroAvatar.vue';
import { useCombatHitFx } from '~/features/hero/composables/useCombatHitFx';
import { actorForCombat, type CombatState } from '~/features/hero/composables/heroActor';
import {
  MONSTER_ACTORS,
  monsterActionForCombat,
  type MonsterType,
} from '~/features/hero/composables/monsterActors';
import { useApiFetch } from '~/composables/useApiFetch';
import { useCombatSocket } from '~/composables/useCombatSocket';
import { currentCharacter } from '~/composables/useCharacter';
import { getUserId } from '~/composables/utils/userId';
import { useCombatStore } from '~/stores/combat';
import { usePlayerStore } from '~/stores/player';

/** o herói final empacotado; se a folha falhar, o palco mostra o retrato */
const HERO_MANIFEST_URL = '/sprites/hero/aprendiz/manifest.json';
/** altura do herói parado no palco, em px; cada monstro tem a sua em `MONSTER_ACTORS` */
const HERO_STAGE_HEIGHT = 124;

const combat = useCombatStore();
const player = usePlayerStore();
const minimal = ref(false);
const breakingTask = ref(false);
const tacticalSteps = ref<string[]>([]);
const tacticalError = ref('');
const { post } = useApiFetch();

// ouve o servidor (dano, crítico, interrupção) e recupera o combate em andamento depois de recarregar a página
onMounted(() => {
  const socket = useCombatSocket();
  socket.connect();
  void socket.refreshState().catch(() => undefined);
});

const SKILL_LABELS: Record<string, string> = {
  focus_quick_flow: 'Fluxo Acelerado',
  focus_interruption_shield: 'Escudo de Concentração',
  focus_deep_mastery: 'Maestria Profunda',
  exec_anchor_extend: 'Eco da Âncora',
  exec_tactical_break: 'Decomposição Tática',
  exec_blitz_opener: 'Abertura Relâmpago',
  cons_extra_freeze: 'Reserva de Inverno',
  cons_threat_radar: 'Radar de Ameaça',
  cons_steady_aura: 'Aura Inabalável',
};

const fsmState = computed<CombatState>(() => combat.state);
const unlockedSkills = computed<string[]>(
  () => (currentCharacter.value as { unlockedSkillIds?: string[] } | null)?.unlockedSkillIds ?? [],
);
const unlockedSkillTitles = computed<string[]>(() =>
  unlockedSkills.value.map((id) => SKILL_LABELS[id] ?? id),
);
const canTacticalBreak = computed(
  () => unlockedSkills.value.includes('exec_tactical_break') && Boolean(combat.entity?.taskId),
);

async function runTacticalBreak() {
  const taskId = combat.entity?.taskId;
  if (!taskId || breakingTask.value) return;
  breakingTask.value = true;
  tacticalError.value = '';
  try {
    const res = await post<{ applied?: boolean; reason?: string; steps?: string[] }>(
      `/combat/tactical-break/${encodeURIComponent(getUserId())}`,
      { taskId },
    );
    if (res?.applied && Array.isArray(res.steps)) {
      tacticalSteps.value = res.steps;
    } else {
      tacticalError.value =
        res?.reason === 'skill-locked'
          ? 'Desbloqueie Decomposição Tática na árvore de habilidades.'
          : 'Não foi possível decompor esta missão agora.';
    }
  } catch {
    tacticalError.value = 'Falha ao decompor missão no servidor.';
  } finally {
    breakingTask.value = false;
  }
}
const lowEnergyAlert = computed(
  () => combat.energyRisk === 'high' || (combat.energyLevel > 0 && combat.energyLevel < 35),
);
const heroPose = computed(() => actorForCombat(fsmState.value));
const monsterType = computed<MonsterType>(() => {
  const t = combat.entity?.monsterType;
  if (t === 'goblin' || t === 'slime' || t === 'golem' || t === 'boss') return t;
  return 'goblin';
});
const monsterProfile = computed(() => MONSTER_ACTORS[monsterType.value]);
const monsterAction = computed(() => monsterActionForCombat(monsterType.value, fsmState.value));

// inimigo vencido: ele cai e o herói comemora (as duas ações tocam uma vez e param no último quadro)
const defeated = computed(() => combat.entity?.status === 'defeated' || combat.entity?.currentHp === 0);
const heroAction = computed(() => (defeated.value ? 'victory' : heroPose.value.action));
const monsterActionNow = computed(() => (defeated.value ? 'defeat' : monsterAction.value));

const { damagePops, monsterStruck, heroHurt, arenaShake } = useCombatHitFx(combat);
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
.skill-pill {
  font-size: 0.7rem;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(56, 189, 248, 0.2);
  border: 1px solid rgba(56, 189, 248, 0.45);
  color: #bae6fd;
}
.energy-recovery-hint {
  margin: 6px 0 0;
  padding: 5px 9px;
  border-radius: 7px;
  background: rgba(245, 158, 11, 0.16);
  border: 1px solid rgba(245, 158, 11, 0.4);
  color: #fde68a;
  font-size: 0.72rem;
}
.minimal-toggle {
  margin-left: auto;
  font-size: 0.7rem;
  opacity: 0.8;
  text-decoration: underline;
}
/* ---------- palco: parede de pedra com duas tochas, chão de lajes ---------- */
.stage-arena {
  --floor: 44px;
  position: relative;
  height: 212px;
  margin-top: 8px;
  border-radius: 8px;
  overflow: hidden;
  isolation: isolate;
  box-shadow: inset 0 0 0 1px rgba(217, 179, 108, 0.18);
}
.fighter {
  position: absolute;
  bottom: calc(var(--floor) - 14px);
  transform: translateX(-50%);
  display: flex;
  align-items: flex-end;
}
.hero-side {
  left: 34%;
  z-index: 2;
}
.enemy-side {
  left: 68%;
  z-index: 1;
}
.ground-shadow {
  position: absolute;
  left: 50%;
  bottom: -5px;
  width: 92%;
  height: 12px;
  transform: translateX(-50%);
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgba(0, 0, 0, 0.55), transparent 70%);
}
.fighter.is-struck :deep(.sprite-stack),
.fighter.is-struck :deep(.fallback-emoji) {
  animation: struck 0.24s ease-out;
}
.fighter.is-hurt :deep(.sprite-stack) {
  animation: hurt 0.32s ease-out;
}
.stage-arena.is-shaking {
  animation: shake 0.36s ease-out;
}

.fighter-label {
  position: absolute;
  bottom: 8px;
  font-size: 0.68rem;
  color: rgba(245, 230, 205, 0.85);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
  white-space: nowrap;
}
.hero-label {
  left: 10px;
}
.enemy-label {
  right: 10px;
  max-width: 55%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.damage-layer {
  position: absolute;
  left: 68%;
  bottom: 120px;
  pointer-events: none;
}
.damage-pop {
  position: absolute;
  left: var(--drift);
  transform: translateX(-50%);
  font-weight: 800;
  font-size: 1rem;
  color: #fff1d6;
  text-shadow:
    0 0 2px #000,
    0 2px 3px rgba(0, 0, 0, 0.8);
  white-space: nowrap;
  animation: rise 0.95s ease-out forwards;
}
.damage-pop.is-crit {
  font-size: 1.15rem;
  color: #fde047;
  animation-duration: 1.3s;
}

@keyframes struck {
  0% {
    filter: brightness(2.6) saturate(0.3);
    transform: translateX(0);
  }
  35% {
    transform: translateX(-5px);
  }
  70% {
    filter: brightness(1.2);
    transform: translateX(3px);
  }
  100% {
    filter: none;
    transform: translateX(0);
  }
}
@keyframes hurt {
  0% {
    filter: brightness(1.6) sepia(1) hue-rotate(-40deg) saturate(3);
    transform: translateX(0);
  }
  40% {
    transform: translateX(-6px);
  }
  100% {
    filter: none;
    transform: translateX(0);
  }
}
@keyframes shake {
  0%,
  100% {
    transform: translate(0, 0);
  }
  25% {
    transform: translate(-4px, 2px);
  }
  50% {
    transform: translate(4px, -2px);
  }
}
@keyframes rise {
  0% {
    opacity: 0;
    transform: translate(-50%, 8px) scale(0.8);
  }
  15% {
    opacity: 1;
    transform: translate(-50%, 0) scale(1.1);
  }
  100% {
    opacity: 0;
    transform: translate(-50%, -38px) scale(1);
  }
}
/* sem movimento: fica o clarão e o número, sem tremer nem subir */
@media (prefers-reduced-motion: reduce) {
  .stage-arena.is-shaking {
    animation: none;
  }
  @keyframes rise {
    0%,
    80% {
      opacity: 1;
      transform: translate(-50%, 0);
    }
    100% {
      opacity: 0;
      transform: translate(-50%, 0);
    }
  }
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
