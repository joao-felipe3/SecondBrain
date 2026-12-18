import { computed, onBeforeUnmount, onMounted, ref, unref, watch, type MaybeRef, type Ref } from 'vue';
import type { CombatState, HeroAction } from './heroActor';
import type { MonsterAction } from './monsterActors';

/**
 * A luta que se vê durante o foco: turnos encenados (avançar, golpear, reagir, recuar) no lugar de uma animação em
 * loop. É só encenação; o dano e o HP continuam vindo do servidor.
 */
export interface Beat {
  /** quanto o momento dura */
  ms: number;
  hero: HeroAction;
  enemy: MonsterAction;
  /** 0 = no próprio lugar, 1 = colado no adversário */
  heroAt: 0 | 1;
  enemyAt: 0 | 1;
  /** quem leva o golpe neste momento (`guard`: o herói apara) */
  impact?: 'enemy' | 'hero' | 'guard';
}

const beat = (
  ms: number,
  hero: HeroAction,
  enemy: MonsterAction,
  heroAt: 0 | 1 = 0,
  enemyAt: 0 | 1 = 0,
  impact?: Beat['impact'],
): Beat => ({ ms, hero, enemy, heroAt, enemyAt, impact });

const BREATH = (ms: number) => beat(ms, 'idle', 'idle');

/** o turno do herói: corre, golpeia `blows` vezes e volta */
function heroTurn(blows: number): Beat[] {
  return [
    beat(700, 'run', 'idle', 1),
    ...Array.from({ length: blows }, () => [
      beat(550, 'attack', 'idle', 1),
      beat(700, 'attack', 'hit', 1, 0, 'enemy'),
    ]).flat(),
    beat(700, 'flee', 'idle', 0),
  ];
}

/** o turno do monstro: avança, ataca e volta; `blocked` diz se o herói apara */
function enemyTurn(blocked: boolean): Beat[] {
  const guard: HeroAction = blocked ? 'defend' : 'idle';
  return [
    beat(800, guard, 'idle', 0, 1),
    beat(900, guard, 'attack', 0, 1),
    beat(800, blocked ? 'defend' : 'hit', 'attack', 0, 1, blocked ? 'guard' : 'hero'),
    beat(800, 'idle', 'idle', 0, 0),
  ];
}

export const SCRIPTS: Record<CombatState, Beat[]> = {
  IDLE: [BREATH(2000)],
  CHARGING: [BREATH(1600), ...heroTurn(1), BREATH(1200), ...enemyTurn(true)],
  FLOW_STATE: [
    BREATH(700),
    ...heroTurn(2),
    BREATH(600),
    ...heroTurn(3),
    BREATH(600),
    ...enemyTurn(true),
  ],
  INTERRUPTED: [BREATH(600), ...enemyTurn(false), BREATH(900), ...enemyTurn(true)],
};

export function useCombatChoreography(
  state: Ref<CombatState>,
  defeated: Ref<boolean>,
  scriptsSource: MaybeRef<Record<CombatState, Beat[]>> = SCRIPTS,
) {
  const step = ref(0);
  /** muda a cada golpe encenado, para o efeito recomeçar */
  const blows = ref(0);
  let timer: ReturnType<typeof setTimeout> | null = null;
  const scriptFor = () => unref(scriptsSource)[state.value] ?? SCRIPTS.IDLE;

  const current = computed<Beat>(() => {
    if (defeated.value) return beat(0, 'victory', 'defeat');
    const script = scriptFor();
    return script[step.value % script.length]!;
  });

  function stop() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function schedule() {
    stop();
    if (defeated.value) return;
    timer = setTimeout(() => {
      step.value = (step.value + 1) % scriptFor().length;
      if (current.value.impact) blows.value += 1;
      schedule();
    }, current.value.ms);
  }

  onMounted(() => {
    watch(
      [state, defeated],
      () => {
        step.value = 0;
        schedule();
      },
      { immediate: true },
    );
  });
  onBeforeUnmount(stop);

  return { current, blows };
}
