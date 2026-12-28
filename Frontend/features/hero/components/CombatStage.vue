<template>
  <div
    class="combat-stage"
    :class="{ 'is-focus-presentation': focusPresentation }"
    :style="backdropStyle"
  >
    <div class="stage-bar">
      <span class="fsm-badge" :class="`is-${combat.state.toLowerCase()}`">{{ combat.state }}</span>
      <span v-if="forest" class="quest-pill">
        {{ questLabel }}
      </span>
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
      <button v-if="focusPresentation" type="button" class="minimal-toggle" @click="switchArt">
        {{ newArt ? 'Arte antiga' : 'Arte nova' }}
      </button>
      <button type="button" class="minimal-toggle" @click="minimal = !minimal">
        {{ minimal ? 'Mostrar arena' : focusPresentation ? 'Simplificar cena' : 'Modo minimalista' }}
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

    <div v-if="!minimal" class="stage-arena">
      <PixelArena
        :compact="!focusPresentation"
        :cover="focusPresentation"
        :focus-sprites="focusPresentation"
        :new-art="newArt"
        :background="background"
        :quest="forest?.quest"
        :paused="paused"
        :monster="forest?.monster"
        :echo="forest?.echo"
        :familiar="forest?.familiar"
      />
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
import { regionOf } from '~/features/adventure/composables/regions';
import { computed, onMounted, ref } from 'vue';
import { isPhoneLayout } from '~/composables/ui/usePhoneLayout';
import { getBrowserHallFallbackProfile } from '~/features/hall/composables/useHallLife';
import { useForestStage } from '~/features/adventure/composables/useForestStage';
import PixelArena from '~/features/hero/components/PixelArena.vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { useCombatSocket } from '~/composables/useCombatSocket';
import { currentCharacter } from '~/composables/useCharacter';
import { getUserId } from '~/composables/utils/userId';
import { useCombatStore } from '~/stores/combat';

const props = withDefaults(
  defineProps<{
    focusPresentation?: boolean;
    /** a tarefa em foco; com quest nela, o palco é a floresta da Aventura */
    questTaskId?: string | null;
    paused?: boolean;
  }>(),
  { focusPresentation: false, questTaskId: null, paused: false },
);

const forest = useForestStage(() => props.questTaskId);
// a arte do PixelLab vale na tela de foco; quem preferir (ou sentir o computador pesar) volta à antiga
const ART_KEY = 'secondbrain:stage:art';
function savedArt(): string | null {
  try {
    return localStorage.getItem(ART_KEY);
  } catch {
    return null;
  }
}
const wantsNewArt = ref(savedArt() !== 'antiga');
const newArt = computed(() => props.focusPresentation && wantsNewArt.value);
function switchArt() {
  wantsNewArt.value = !wantsNewArt.value;
  try {
    localStorage.setItem(ART_KEY, wantsNewArt.value ? 'nova' : 'antiga');
  } catch {
    // sem localStorage: a escolha vale só até recarregar
  }
}

const questLabel = computed(() => {
  const region = regionOf(forest.value?.region);
  const doing = forest.value?.quest === 'gather' ? region.gather.pill : '🏹 Caçando';
  return `${doing} ${region.at}`;
});

const background = computed(() => {
  // o chefe tem a arena dele
  const boss = !!forest.value?.boss;
  const scene = regionOf(forest.value?.region).scene;
  if (scene) return `/sprites/scenes/${boss ? scene.boss : scene.walk}.webp`;
  if (newArt.value) return `/sprites/scenes/${boss ? 'floresta-chefe-px' : 'trilha-px'}.webp`;
  if (forest.value) return '/sprites/adventure/floresta-foco.webp';
  return props.focusPresentation ? '/sprites/scenes/masmorra-focus.webp' : undefined;
});

/** em volta da cena nova fica ela mesma, escurecida; na arte antiga, a masmorra do CSS */
const backdropStyle = computed(() =>
  newArt.value
    ? {
        '--stage-backdrop': `linear-gradient(rgba(10, 6, 4, 0.62), rgba(10, 6, 4, 0.62)), url(${background.value})`,
      }
    : {},
);

const combat = useCombatStore();
// celular fraco (ou com economia de dados) começa com a cena simplificada; o botão mostra a arena
const minimal = ref(isPhoneLayout() && getBrowserHallFallbackProfile().conservative);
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
  focus_second_wind: 'Segundo Fôlego',
  exec_long_anchor: 'Âncora Longa',
  cons_deep_roots: 'Raízes Fundas',
};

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
.quest-pill {
  color: #a7f3d0;
  font-weight: 700;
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
/* a arena invade o respiro lateral da moldura: no painel do foco, cada pixel de largura conta */
.stage-arena {
  margin: 8px -8px 0;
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
