<template>
  <!-- Prova do PixelLab (só no /hero-lab, Project/FASE-10-PROVA-PIXELLAB.md): o herói contra os monstros novos na floresta.
       Usa a mesma coreografia, os mesmos efeitos e o mesmo estilo do PixelArena, que fica como está. -->
  <div ref="frameEl" class="pixel-arena-frame">
    <div class="pixel-viewport" :style="sizeStyle">
      <div class="pixel-arena" :class="{ 'is-shaking': fx.arenaShake.value }" :style="arenaStyle">
        <div
          v-for="side in peaceful ? ['hero' as const] : SIDES"
          :key="side"
          class="pixel-fighter"
          :class="[
            `is-${side}`,
            side === 'enemy' && `is-${foe.size}`,
            {
              'is-acting': beat[`${side}At`] === 1,
              'is-struck': side === 'enemy' && fx.monsterStruck.value,
              'is-hurt': side === 'hero' && fx.heroHurt.value,
            },
          ]"
          :style="near(side, 0, 0)"
        >
          <span class="pixel-shadow" />
          <ActionSpritePlayer
            :manifest-url="side === 'hero' ? heroManifest : foeManifest"
            :action="side === 'hero' ? beat.hero : foeAction"
            :equipped="side === 'hero' ? { cabeca: hat } : {}"
            :zoom="zoom"
            :size="48"
            :fallback-mode="side === 'hero' ? 'hero' : 'emoji'"
            :fallback-emoji="foe.emoji"
            force-motion
          />
        </div>

        <StoryVisitor v-if="person" :key="person" :person="person" :spot="visitorSpot" :zoom="zoom" />
        <SceneFamiliar
          v-if="familiar"
          :key="`${familiar}-${scene}`"
          :familiar="familiar"
          :spot="familiarSpot"
          :zoom="zoom"
          :faces-left="resting"
          :victorious="defeated && !peaceful"
        />

        <span
          v-if="beat.impact"
          :key="`golpe-${blows}`"
          class="pixel-fx"
          :class="IMPACT_CLASS[beat.impact]"
          :style="{
            ...(beat.impact === 'enemy' ? near('enemy', -12, -foe.chest) : near('hero', 12, -34)),
            '--frames': 6,
            '--size': beat.impact === 'guard' ? 36 : 48,
          }"
        />

        <template v-for="pop in peaceful ? [] : fx.damagePops.value" :key="pop.id">
          <span
            class="pixel-fx is-spark"
            :style="{ ...near('enemy', 5, -foe.chest), '--frames': 5, '--size': 24 }"
          />
          <span
            class="pixel-number"
            :class="{ 'is-crit': pop.crit }"
            :style="near('enemy', pop.drift / 3, -foe.head)"
          >
            <span
              v-for="(digit, i) in digits(pop.text)"
              :key="i"
              class="pixel-glyph"
              :style="{
                backgroundPosition: `calc(${digit} * -7 * var(--g)) calc(${pop.crit ? 1 : 0} * -9 * var(--g))`,
              }"
            />
          </span>
        </template>
      </div>
    </div>

    <StoryTalk v-if="person" :person="person" :style="{ maxWidth: sizeStyle.width }" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import ActionSpritePlayer from '~/features/hero/components/ActionSpritePlayer.vue';
import SceneFamiliar from '~/features/hero/components/SceneFamiliar.vue';
import StoryTalk from '~/features/hero/components/StoryTalk.vue';
import StoryVisitor from '~/features/hero/components/StoryVisitor.vue';
import {
  SCRIPTS,
  useCombatChoreography,
  type Beat,
} from '~/features/hero/composables/useCombatChoreography';
import type { MonsterType } from '~/features/hero/composables/monsterActors';
import { useCombatHitFx } from '~/features/hero/composables/useCombatHitFx';
import {
  type FamiliarId,
  type HatId,
  type StoryPersonId,
} from '~/features/hero/composables/storyPeople';
import { useCombatStore } from '~/stores/combat';

type Side = 'hero' | 'enemy';

const SIDES: Side[] = ['hero', 'enemy'];
/** medidas em px de arte, como em `monsterActors.ts` */
interface Foe {
  manifestUrl: string;
  emoji: string;
  size: 'small' | 'large';
  chest: number;
  head: number;
  /** a distância entre os dois quando um avança: a espada alcança de mais longe, sem pisar na arma do outro */
  reach: Record<Side, number>;
  /** a travessia, em ciclos inteiros da corrida, para os pés não deslizarem */
  walkMs: number;
}
const GROLM: Foe = {
  manifestUrl: '/sprites/monsters/grolm-px/manifest.json',
  emoji: '👑',
  size: 'large',
  chest: 26,
  head: 94,
  reach: { hero: 74, enemy: 64 },
  walkMs: 1500,
};
const GOBLIN: Foe = {
  manifestUrl: '/sprites/monsters/goblin-pl/manifest.json',
  emoji: '👺',
  size: 'small',
  chest: 15,
  head: 70,
  reach: { hero: 62, enemy: 58 },
  walkMs: 1140,
};
const GOLEM: Foe = {
  manifestUrl: '/sprites/monsters/golem-pl/manifest.json',
  emoji: '🪨',
  size: 'large',
  chest: 40,
  head: 106,
  reach: { hero: 78, enemy: 78 },
  walkMs: 2000,
};
const KNIGHT: Foe = {
  manifestUrl: '/sprites/monsters/knight-pl/manifest.json',
  emoji: '🗡️',
  size: 'large',
  chest: 46,
  head: 132,
  reach: { hero: 84, enemy: 86 },
  walkMs: 2000,
};
const SLIME: Foe = {
  manifestUrl: '/sprites/monsters/slime-pl/manifest.json',
  emoji: '🟢',
  size: 'small',
  chest: 8,
  head: 52,
  reach: { hero: 58, enemy: 60 },
  walkMs: 1600,
};
const KOBOLD: Foe = {
  manifestUrl: '/sprites/monsters/kobold-pl/manifest.json',
  emoji: '⛏️',
  size: 'small',
  chest: 20,
  head: 76,
  reach: { hero: 62, enemy: 50 },
  walkMs: 1140,
};
const DORN: Foe = {
  manifestUrl: '/sprites/monsters/dorn-pl/manifest.json',
  emoji: '🔨',
  size: 'large',
  chest: 24,
  head: 80,
  reach: { hero: 70, enemy: 62 },
  walkMs: 2000,
};
const TOAD: Foe = {
  manifestUrl: '/sprites/monsters/sapo-pl/manifest.json',
  emoji: '🐸',
  size: 'small',
  chest: 22,
  head: 82,
  reach: { hero: 62, enemy: 58 },
  walkMs: 1780,
};
const WISP: Foe = {
  manifestUrl: '/sprites/monsters/fogo-pl/manifest.json',
  emoji: '🔥',
  size: 'small',
  chest: 28,
  head: 74,
  reach: { hero: 60, enemy: 56 },
  walkMs: 1330,
};
const MORGA: Foe = {
  manifestUrl: '/sprites/monsters/morga-pl/manifest.json',
  emoji: '🧙',
  size: 'large',
  chest: 26,
  head: 96,
  reach: { hero: 68, enemy: 70 },
  walkMs: 2000,
};
const ARMOUR: Foe = {
  manifestUrl: '/sprites/monsters/armadura-pl/manifest.json',
  emoji: '🛡️',
  size: 'small',
  chest: 32,
  head: 90,
  reach: { hero: 64, enemy: 60 },
  walkMs: 2000,
};
const BOOK: Foe = {
  manifestUrl: '/sprites/monsters/livro-pl/manifest.json',
  emoji: '📕',
  size: 'small',
  chest: 16,
  head: 64,
  reach: { hero: 62, enemy: 56 },
  walkMs: 2000,
};
const SCRIBE: Foe = {
  manifestUrl: '/sprites/monsters/escriba-pl/manifest.json',
  emoji: '🪶',
  size: 'large',
  chest: 32,
  head: 102,
  reach: { hero: 68, enemy: 54 },
  walkMs: 2000,
};
/** os monstros das regiões novas, que o jogo ainda não conhece */
const NEW_FOES: Record<string, Foe> = {
  kobold: KOBOLD,
  dorn: DORN,
  sapo: TOAD,
  fogo: WISP,
  morga: MORGA,
  armadura: ARMOUR,
  livro: BOOK,
  escriba: SCRIBE,
};
const FOES: Record<MonsterType, Foe> = {
  goblin: GOBLIN,
  slime: SLIME,
  golem: GOLEM,
  boss: KNIGHT,
  chief: GROLM,
};
/** as medidas das cenas de `scene_forest.py` e `scene_pixen.py`, iguais em todas */
const SCENE = { width: 480, height: 270 };
type Stands = Record<Side, [number, number]>;
const STANDS: Stands = { hero: [152, 208], enemy: [328, 196] };
/** onde o fundo é alto (a vila do acampamento, as estantes da biblioteca), o chão livre começa mais embaixo */
const LOW_STANDS: Record<string, Stands> = {
  'acampamento-px': { hero: [152, 236], enemy: [328, 226] },
  'biblioteca-px': { hero: [152, 240], enemy: [328, 230] },
  'salao-px': { hero: [152, 226], enemy: [328, 214] },
  'pausa-px': { hero: [212, 178], enemy: [328, 196] },
  // à esquerda do abismo
  'ponte-px': { hero: [112, 172], enemy: [238, 164] },
  'ponte-caida-px': { hero: [112, 172], enemy: [238, 164] },
};
/** no acampamento da pausa não há luta: o herói fica sozinho, parado junto do fogo */
const REST_SCENE = 'pausa-px';
/** junto do fogo, do outro lado da fogueira, sobra lugar para o familiar e para quem veio conversar */
const REST_FAMILIAR: [number, number] = [318, 158];
const REST_VISITOR: [number, number] = [372, 200];
const REST_BEAT: Beat = { ms: 0, hero: 'idle', enemy: 'idle', heroAt: 0, enemyAt: 0 };
const IMPACT_CLASS = { guard: 'is-shield', hero: 'is-slash is-on-hero', enemy: 'is-slash' } as const;
/** a luta de sempre, com mais tempo nos momentos em que o monstro avança ou recua */
const scriptsFor = (walkMs: number) =>
  Object.fromEntries(
    Object.entries(SCRIPTS).map(([state, beats]) => [
      state,
      beats.map((b, i) => (b.enemyAt === (beats[i - 1]?.enemyAt ?? 0) ? b : { ...b, ms: walkMs })),
    ]),
  ) as typeof SCRIPTS;

/** `maxZoom` é o teto da ampliação, para comparar ×2 com ×3 na mesma tela; `hero` é a pasta do herói;
 *  `newFoe` põe um de `NEW_FOES` no lugar do monstro do combate; `echo` troca o monstro pelo seu Eco da Névoa;
 *  `person` troca a luta por um encontro da história, com a fala embaixo da cena */
const props = withDefaults(
  defineProps<{
    maxZoom?: number;
    scene?: string;
    hero?: string;
    newFoe?: string;
    echo?: boolean;
    hat?: HatId | '';
    familiar?: FamiliarId | '';
    person?: StoryPersonId | '';
  }>(),
  {
    maxZoom: 3,
    scene: 'trilha-px',
    hero: 'aprendiz-pl',
    newFoe: '',
    echo: false,
    hat: '',
    familiar: '',
    person: '',
  },
);

const combat = useCombatStore();
const fx = useCombatHitFx(combat);
const foe = computed(
  () => NEW_FOES[props.newFoe] ?? FOES[combat.entity?.monsterType as MonsterType] ?? GROLM,
);
/** os ecos são feitos por `mist_echo.py`; o Cavaleiro não tem, porque é ele quem levanta a névoa */
const foeManifest = computed(() =>
  props.echo && foe.value !== KNIGHT
    ? foe.value.manifestUrl.replace(/-p[lx]\//, '-eco/')
    : foe.value.manifestUrl,
);

const resting = computed(() => props.scene === REST_SCENE);
/** sem luta: na pausa e nos encontros da história */
const peaceful = computed(() => resting.value || !!props.person);
const stands = computed(() => LOW_STANDS[props.scene] ?? STANDS);
const visitorSpot = computed((): [number, number] => {
  const [x, y] = stands.value.hero;
  return resting.value ? REST_VISITOR : [x + 106, y - 4];
});
const familiarSpot = computed((): [number, number] => {
  const [x, y] = stands.value.hero;
  return resting.value ? REST_FAMILIAR : [x - 52, y + 4];
});
/** com chapéu, o corpo é o de cabelo baixo (`head_gear.py`) e o chapéu vai por cima, quadro a quadro */
const heroManifest = computed(() =>
  props.hat
    ? `/sprites/hero/pecas/cabelo-baixo/${props.hero}/manifest.json`
    : `/sprites/hero/${props.hero}/manifest.json`,
);
const defeated = computed(() => combat.entity?.status === 'defeated' || combat.entity?.currentHp === 0);
const { current: fightBeat, blows } = useCombatChoreography(
  computed(() => combat.state),
  defeated,
  computed(() => scriptsFor(foe.value.walkMs)),
);
const beat = computed(() => (peaceful.value ? REST_BEAT : fightBeat.value));

const frameEl = ref<HTMLElement | null>(null);
const frameWidth = ref(0);
// só ampliação inteira: com 1,5× os pixels saem de tamanhos diferentes
const zoom = computed(() =>
  Math.min(props.maxZoom, Math.max(1, Math.floor(frameWidth.value / SCENE.width))),
);
const sizeStyle = computed(() => ({
  width: `${SCENE.width * zoom.value}px`,
  height: `${SCENE.height * zoom.value}px`,
}));
const arenaStyle = computed(() => ({
  ...sizeStyle.value,
  '--z': `${zoom.value}px`,
  '--walk': `${foe.value.walkMs}ms`,
  backgroundImage: `url(/sprites/scenes/${props.scene}.webp)`,
}));

// avança andando e recua de costas, sem tirar os olhos do herói
const marching = ref(false);
let marchTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  () => beat.value.enemyAt,
  () => {
    marching.value = true;
    clearTimeout(marchTimer);
    marchTimer = setTimeout(() => (marching.value = false), foe.value.walkMs);
  },
);
const foeAction = computed(() => {
  if (!marching.value || beat.value.enemy !== 'idle') return beat.value.enemy;
  return beat.value.enemyAt === 1 ? 'run' : 'flee';
});

/** um ponto junto de um lutador, onde ele estiver agora */
function near(side: Side, dx: number, dy: number): Record<string, string> {
  const { hero, enemy } = stands.value;
  const run = enemy[0] - hero[0] - foe.value.reach[side];
  const moved = side === 'hero' ? beat.value.heroAt * run : -beat.value.enemyAt * run;
  const [x, y] = stands.value[side];
  return { left: `${(x + moved + dx) * zoom.value}px`, top: `${(y + dy) * zoom.value}px` };
}

/** os algarismos do dano na folha `digits.webp`; o sinal de menos é o 10 */
function digits(text: string): number[] {
  return [...text.replace(/[^\d−]/g, '')].map((ch) => (ch === '−' ? 10 : Number(ch)));
}

let resize: ResizeObserver | null = null;
function fit() {
  frameWidth.value = frameEl.value?.clientWidth ?? 0;
}
onMounted(() => {
  fit();
  if (typeof ResizeObserver !== 'undefined' && frameEl.value) {
    resize = new ResizeObserver(fit);
    resize.observe(frameEl.value);
  }
});
onBeforeUnmount(() => {
  resize?.disconnect();
  clearTimeout(marchTimer);
});
</script>

<style scoped src="./pixelArena.css"></style>
<style scoped>
.pixel-fighter.is-enemy {
  transition-duration: var(--walk);
}
.is-large .pixel-shadow {
  width: calc(var(--z) * 50);
  height: calc(var(--z) * 11);
  bottom: calc(var(--z) * -4);
}
.is-small .pixel-shadow {
  width: calc(var(--z) * 30);
  height: calc(var(--z) * 7);
}
</style>
