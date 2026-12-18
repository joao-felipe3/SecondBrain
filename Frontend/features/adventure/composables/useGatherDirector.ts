import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue';

/**
 * A colheita que se vê durante o foco: o herói anda de erva em erva, agacha uma vez, colhe e segue; as colhidas brotam
 * de novo aos poucos. É só encenação: as ervas de verdade vêm do servidor, no fim do foco, então nada aqui conta nem
 * mostra número.
 */
export type HerbStage = 0 | 1 | 2;
export interface HerbSpot {
  id: number;
  /** onde a erva nasce, em px da cena a partir de onde o herói fica parado */
  dx: number;
  dy: number;
  /** 0 = só o tufo da colheita, 1 = broto, 2 = erva com os botões de mana abertos */
  stage: HerbStage;
}
/** quanto da caminhada do herói a câmera acompanha: o resto ele anda na tela, e o chão passa por trás */
export const CAMERA_FOLLOW = 0.5;
export type GatherAction = 'idle' | 'run' | 'gather';

const SPOTS: ReadonlyArray<readonly [number, number]> = [
  [44, 4],
  [98, -8],
  [152, 2],
  [72, 14],
];
/** o herói para este tanto à esquerda da erva, de frente para ela */
const REACH = 15;
/** px da cena por segundo; abaixo do mínimo o passo parece um pulo */
const WALK_SPEED = 52;
const MIN_WALK_MS = 900;
/** a folha `gather` dura 14 quadros a 12/s; a mão chega ao chão perto da metade */
const GATHER_MS = 1170;
const PICK_AT_MS = 620;
const LOOK_MS = 1100;
/** quanto a erva leva para virar broto e depois erva de novo */
const SPROUT_MS = 3500;
const GROWN_MS = 7500;

export function useGatherDirector(active: Ref<boolean>) {
  const spots = ref<HerbSpot[]>([]);
  const hero = ref({ x: 0, y: 0 });
  const flip = ref(false);
  const action = ref<GatherAction>('idle');
  const walkMs = ref(0);
  /** a última colheita, para o brilho que sobe da erva (um número novo a cada uma) */
  const picked = ref<{ n: number; spot: number } | null>(null);
  /** o quanto o chão andou para trás (px da cena): as ervas e o fundo andam juntos */
  const cam = computed(() => hero.value.x * CAMERA_FOLLOW);

  let timers: ReturnType<typeof setTimeout>[] = [];
  let next = 0;
  let count = 0;

  const later = (ms: number, fn: () => void) => {
    timers.push(setTimeout(fn, ms));
  };

  function pick(spot: HerbSpot) {
    spot.stage = 0;
    picked.value = { n: ++count, spot: spot.id };
    later(SPROUT_MS, () => (spot.stage = 1));
    later(GROWN_MS, () => (spot.stage = 2));
  }

  function visit() {
    if (!active.value) return;
    const spot = spots.value[next % spots.value.length]!;
    const target = { x: spot.dx - REACH, y: spot.dy };
    const distance = Math.hypot(target.x - hero.value.x, target.y - hero.value.y);
    const ms = Math.max(MIN_WALK_MS, (distance / WALK_SPEED) * 1000);
    flip.value = target.x < hero.value.x - 1;
    action.value = 'run';
    walkMs.value = ms;
    hero.value = target;
    later(ms, () => {
      flip.value = false;
      action.value = 'gather';
      later(PICK_AT_MS, () => pick(spot));
      later(GATHER_MS, () => {
        action.value = 'idle';
        later(LOOK_MS, () => {
          next++;
          visit();
        });
      });
    });
  }

  function stop() {
    timers.forEach(clearTimeout);
    timers = [];
    hero.value = { x: 0, y: 0 };
    flip.value = false;
    action.value = 'idle';
    picked.value = null;
  }

  function start() {
    stop();
    next = 0;
    spots.value = SPOTS.map(([dx, dy], id) => ({ id, dx, dy, stage: 2 as HerbStage }));
    visit();
  }

  watch(active, (on) => (on ? start() : stop()), { immediate: true });
  onBeforeUnmount(stop);

  return { spots, hero, cam, flip, action, walkMs, picked };
}
