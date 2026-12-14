import { onBeforeUnmount, ref, watch, type Ref } from 'vue';
import type { useCombatStore } from '~/stores/combat';

/**
 * Efeitos de golpe do palco do combate: o monstro pisca e o número do dano sobe a cada queda de HP; o crítico treme
 * o palco; a interrupção faz o herói piscar. As marcas ficam ligadas por um instante e desligam sozinhas.
 */
export interface DamagePop {
  id: number;
  text: string;
  crit: boolean;
  drift: number;
}

export function useCombatHitFx(combat: ReturnType<typeof useCombatStore>) {
  const damagePops = ref<DamagePop[]>([]);
  const monsterStruck = ref(false);
  const heroHurt = ref(false);
  const arenaShake = ref(false);
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let popSeq = 0;
  let seenCrit = combat.lastCriticalStrike;
  let seenInterrupt = combat.lastInterrupted;

  function later(ms: number, fn: () => void) {
    const t = setTimeout(() => {
      timers.delete(t);
      fn();
    }, ms);
    timers.add(t);
  }

  function pulse(flag: Ref<boolean>, ms: number) {
    flag.value = false;
    // um quadro desligado para a animação recomeçar quando os golpes vêm seguidos
    later(16, () => {
      flag.value = true;
      later(ms, () => (flag.value = false));
    });
  }

  function showDamage(amount: number, crit: boolean) {
    const id = ++popSeq;
    damagePops.value = [
      ...damagePops.value.slice(-4),
      { id, text: crit ? `CRÍTICO −${amount}` : `−${amount}`, crit, drift: ((id * 37) % 31) - 15 },
    ];
    later(crit ? 1300 : 950, () => (damagePops.value = damagePops.value.filter((p) => p.id !== id)));
    pulse(monsterStruck, 240);
    if (crit) pulse(arenaShake, 360);
  }

  watch(
    () => [combat.entity?.id, combat.entity?.currentHp, combat.lastCriticalStrike] as const,
    ([id, hp, crit], [prevId, prevHp]) => {
      if (id == null || hp == null || id !== prevId || prevHp == null || hp >= prevHp) return;
      const isCrit = crit != null && crit !== seenCrit && crit.currentHp === hp;
      if (isCrit) seenCrit = crit;
      showDamage(isCrit ? crit.damage : prevHp - hp, isCrit);
    },
  );

  watch(
    () => combat.lastInterrupted,
    (event) => {
      if (!event || event === seenInterrupt) return;
      seenInterrupt = event;
      pulse(heroHurt, 320);
    },
  );

  onBeforeUnmount(() => {
    timers.forEach(clearTimeout);
    timers.clear();
  });

  return { damagePops, monsterStruck, heroHurt, arenaShake };
}
