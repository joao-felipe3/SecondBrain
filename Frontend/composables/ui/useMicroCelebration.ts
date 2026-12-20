import { ref } from 'vue';
import { useSettings, type VariableRewardTier } from '~/composables/useSettings';
import { getUserId } from '~/composables/utils/userId';

export interface MicroCelebration {
  id: string;
  taskName: string;
  bonusLabel: string | null;
}

const BONUS_BY_TIER: Record<Exclude<VariableRewardTier, 'off'>, { chance: number; label: string }> = {
  light: { chance: 0.1, label: '+25% XP bônus' },
  medium: { chance: 0.15, label: '+50% XP bônus' },
  high: { chance: 0.2, label: '+100% XP bônus' },
};

function seededUnit(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) / 0x1_0000_0000;
}

export function evaluateVariableBonus(
  taskId: string,
  tier: VariableRewardTier,
  enabled: boolean,
): string | null {
  if (!enabled || tier === 'off') return null;
  const cfg = BONUS_BY_TIER[tier];
  if (!cfg) return null;
  const roll = seededUnit(`task:completed:${taskId}:surpresa`);
  return roll < cfg.chance ? cfg.label : null;
}

const activeCelebration = ref<MicroCelebration | null>(null);
let dismissTimer: ReturnType<typeof setTimeout> | null = null;

function playCelebrationChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.06);
      gain.gain.setValueAtTime(0.06, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.24);
    });
  } catch {
    // Sem suporte a Web Audio (ex.: jsdom ou autoplay bloqueado)
  }
}

export function useMicroCelebration() {
  const { effective, updateSettings } = useSettings();

  function clearCelebration() {
    if (dismissTimer !== null) {
      clearTimeout(dismissTimer);
      dismissTimer = null;
    }
    activeCelebration.value = null;
  }

  function triggerTaskCelebration(task: { _id?: string; id?: string; name?: string }) {
    const s = effective.value;
    if (!s.microCelebrationEnabled) return null;
    const taskId = String(task._id ?? task.id ?? 'task');
    const variableOn = s.enabledModules?.variableRewards !== false;
    const bonusLabel = evaluateVariableBonus(taskId, s.variableRewardsTier, variableOn);

    clearCelebration();
    const payload: MicroCelebration = {
      id: taskId,
      taskName: String(task.name || 'Missão cumprida'),
      bonusLabel,
    };
    activeCelebration.value = payload;

    if (s.soundEnabled) playCelebrationChime();

    if (typeof window !== 'undefined') {
      dismissTimer = setTimeout(() => {
        activeCelebration.value = null;
        dismissTimer = null;
      }, 4500);
    }
    return payload;
  }

  async function disableCelebrationsQuick() {
    clearCelebration();
    try {
      await updateSettings(getUserId(), { microCelebrationEnabled: false });
    } catch {
      // Ignora erro offline/testes
    }
  }

  return {
    activeCelebration,
    triggerTaskCelebration,
    clearCelebration,
    disableCelebrationsQuick,
  };
}
