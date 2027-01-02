<template>
  <!-- O combate em pixel art (Project/adr/020-phase-10-pixel-art-direction.md): a sala, os atores e os efeitos na mesma grade,
       ampliados por um inteiro para os pixels não borrarem. Com `compact`, mostra só o meio da sala, onde se luta.
       Anima mesmo com a redução de movimento do sistema, como o Saguão (decisão A1); para calar, há o modo
       minimalista do palco. -->
  <div ref="frameEl" class="pixel-arena-frame">
    <div class="pixel-viewport" :style="viewportStyle">
      <div
        class="pixel-arena"
        :class="{ 'is-shaking': fx.arenaShake.value, 'is-new-art': newArt }"
        :style="arenaStyle"
      >
        <!-- chama das tochas (o suporte já está na cena) -->
        <span
          v-for="(torch, i) in flames"
          :key="`chama-${i}`"
          class="pixel-flame"
          :style="{
            ...at(torch, -scene.flame!.width / 2, -scene.flame!.height + 1),
            width: `${scene.flame!.width * zoom}px`,
            height: `${scene.flame!.height * zoom}px`,
            backgroundImage: `url(${scene.flame!.sheet})`,
            backgroundSize: `${scene.flame!.width * scene.flame!.frames * zoom}px 100%`,
            '--strip': `${-scene.flame!.width * scene.flame!.frames * zoom}px`,
            animationDelay: `${-i * 0.17}s`,
          }"
        />
        <!-- brasas das tochas e poeira no ar: pixels soltos, na mesma grade da cena -->
        <span
          v-for="mote in motes"
          :key="mote.id"
          class="pixel-mote"
          :class="`is-${mote.kind}`"
          :style="{
            ...at([mote.x, mote.y]),
            animationDuration: `${mote.duration}s`,
            animationDelay: `${mote.delay}s`,
          }"
        />
        <!-- só no trecho calmo: nunca numa luta, nem com o herói escondido -->
        <PartnerOnTrail
          v-if="newArt && gathering && !paused && !defeated"
          :zoom="zoom"
          :shift="gather.cam.value"
          :shift-ms="gather.walkMs.value"
        />
        <!-- na coleta, as ervas de mana do chão: o herói anda até cada uma e colhe -->
        <GatherHerbs
          v-if="quest === 'gather'"
          :spots="gather.spots.value"
          :stand="scene.stands.hero"
          :zoom="zoom"
          :unit="fighterUnit"
          :picked="gather.picked.value"
          :shift="gather.cam.value"
          :shift-ms="gather.walkMs.value"
        />
        <div
          v-for="side in sides"
          :key="side"
          class="pixel-fighter"
          :class="[
            `is-${side}`,
            `${side}-side`,
            side === 'enemy' ? (newArt ? `is-${foe.size}` : `is-${enemy.type}`) : null,
            {
              'is-acting': beat[`${side}At`] === 1,
              'is-advancing': side === 'enemy' && marching && !newArt,
              'is-struck': side === 'enemy' && fx.monsterStruck.value,
              'is-hurt': side === 'hero' && fx.heroHurt.value,
            },
          ]"
          :style="{
            ...near(side, 0, 0),
            '--z': `${fighterUnit}px`,
            ...(side === 'hero' && gathering ? { transition: walking } : {}),
          }"
        >
          <span class="pixel-shadow" />
          <ActionSpritePlayer
            :manifest-url="side === 'hero' ? heroManifestUrl : enemyManifestUrl"
            :action="side === 'hero' ? heroAction : monsterAction"
            :zoom="spriteZoom"
            :flip="side === 'enemy' ? !newArt && enemy.flip : gathering && gather.flip.value"
            :size="48"
            :fallback-mode="side === 'hero' ? 'hero' : 'emoji'"
            :fallback-emoji="enemy.emoji"
            force-motion
            :unarmed="side === 'hero' && gathering"
          >
            <!-- sem a folha do herói, entra o retrato dele (item 54) -->
            <template v-if="side === 'hero'" #fallback>
              <div class="pixel-portrait">
                <HeroAvatar crop="portrait" :level="player.level" :equipped="player.equipped" />
              </div>
            </template>
          </ActionSpritePlayer>
        </div>

        <!-- o familiar é da arte nova: a antiga tem outra grade -->
        <SceneFamiliar
          v-if="newArt && shownFamiliar"
          :key="shownFamiliar"
          :familiar="shownFamiliar"
          :spot="familiarSpot"
          :zoom="zoom"
          :moving="gathering && heroAction === 'run'"
          :faces-left="gathering && gather.flip.value"
          :victorious="defeated"
        />

        <!-- efeitos por ação do herói (defesa, corrida/fuga, vitória) -->
        <span
          v-if="heroAction === 'defend'"
          class="pixel-fx is-shield is-loop"
          :style="{ ...near('hero', 14, -32), '--frames': 6, '--size': 36 }"
        />
        <span
          v-if="heroAction === 'flee' || heroAction === 'run'"
          class="pixel-fx is-dust is-loop"
          :style="{ ...near('hero', -8, -8), '--frames': 5, '--size': 24 }"
        />
        <span
          v-if="heroAction === 'victory'"
          class="pixel-fx is-aura is-loop"
          :style="{ ...near('hero', 0, -34), '--frames': 6, '--size': 36 }"
        />
        <!-- os momentos do foco: o Fluxo e o Escudo, de relance e sem resposta -->
        <template v-if="moments.moment.value && !gathering">
          <span
            :key="`momento-${moments.stamp.value}`"
            class="pixel-fx is-moment"
            :class="`is-${MOMENT_CLASS[moments.moment.value]}`"
            :style="{ ...momentSpot(moments.moment.value, -30), ...MOMENT_SHEETS[moments.moment.value] }"
          />
          <span
            v-if="MOMENT_LINES[moments.moment.value]"
            class="pixel-moment-line"
            :style="momentSpot(moments.moment.value, -62)"
          >
            {{ MOMENT_LINES[moments.moment.value] }}
          </span>
        </template>
        <span
          v-if="!gathering && enemy.type === 'boss' && combat.gateReasons.length > 0"
          class="pixel-gate-lock"
          :style="near('enemy', 0, -enemy.head - 8)"
        >
          🔒 Portão selado
        </span>

        <!-- os golpes encenados: faísca em quem leva, escudo em quem apara -->
        <span
          v-if="beat.impact && !gathering"
          :key="`golpe-${blows}`"
          class="pixel-fx"
          :class="
            beat.impact === 'guard'
              ? 'is-shield'
              : beat.impact === 'hero'
                ? 'is-slash is-on-hero'
                : 'is-slash'
          "
          :style="{
            ...(beat.impact === 'enemy' ? near('enemy', -12, -enemy.chest) : near('hero', 12, -34)),
            '--frames': 6,
            '--size': beat.impact === 'guard' ? 36 : 48,
          }"
        />

        <!-- cada golpe: arco e faísca sobre o inimigo, e o número subindo -->
        <template v-for="pop in pops" :key="pop.id">
          <span
            class="pixel-fx is-slash"
            :style="{ ...near('enemy', -14, -enemy.chest - 4), '--frames': 6, '--size': 48 }"
          />
          <span
            class="pixel-fx is-spark"
            :style="{
              ...near('enemy', 5, -enemy.chest + (pop.id % 3) * 5),
              '--frames': 5,
              '--size': 24,
            }"
          />
          <span
            class="pixel-number"
            :class="{ 'is-crit': pop.crit }"
            :data-text="pop.text"
            :style="near('enemy', pop.drift / 3, -enemy.head)"
          >
            <span
              v-for="(ch, i) in glyphs(pop.crit ? pop.text.replace(/\D/g, '') : pop.text)"
              :key="i"
              class="pixel-glyph"
              :style="{
                backgroundPosition: `calc(${ch} * -7 * var(--g)) calc(${pop.crit ? 1 : 0} * -9 * var(--g))`,
              }"
            />
          </span>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import GatherHerbs from '~/features/adventure/components/GatherHerbs.vue';
import PartnerOnTrail from '~/features/adventure/components/PartnerOnTrail.vue';
import { useGatherDirector } from '~/features/adventure/composables/useGatherDirector';
import ActionSpritePlayer from '~/features/hero/components/ActionSpritePlayer.vue';
import HeroAvatar from '~/features/hero/components/HeroAvatar.vue';
import SceneFamiliar from '~/features/hero/components/SceneFamiliar.vue';
import type { FamiliarId } from '~/features/hero/composables/storyPeople';
import { SCRIPTS, useCombatChoreography } from '~/features/hero/composables/useCombatChoreography';
import { useClassHero, useHeroFamiliar } from '~/features/hero/composables/classHero';
import { FOES, scriptsFor } from '~/features/hero/composables/pixellabFoes';
import { MONSTER_ACTORS, type MonsterType } from '~/features/hero/composables/monsterActors';
import { useCombatHitFx } from '~/features/hero/composables/useCombatHitFx';
import {
  MOMENT_LINES,
  type FocusMoment,
  MOMENT_SHEETS,
  useFocusMoments,
} from '~/features/hero/composables/useFocusMoments';
import { useCombatStore } from '~/stores/combat';
import { usePlayerStore } from '~/stores/player';

interface PixelScene {
  sheet: string;
  width: number;
  height: number;
  stands: { hero: [number, number]; enemy: [number, number] };
  torches?: [number, number][];
  flame?: { sheet: string; frames: number; width: number; height: number };
}

const SIDES = ['hero', 'enemy'] as const;
const HERO_URL = '/sprites/hero/aprendiz-px/manifest.json';
const FOCUS_HERO_URL = '/sprites/hero/aprendiz-focus-px/manifest.json';
const FOCUS_MONSTER_URLS: Record<MonsterType, string> = {
  goblin: '/sprites/monsters/goblin-focus-px/manifest.json',
  slime: '/sprites/monsters/slime-focus-px/manifest.json',
  golem: '/sprites/monsters/golem-focus-px/manifest.json',
  boss: '/sprites/monsters/knight-focus-px/manifest.json',
  chief: '/sprites/monsters/chief-focus-px/manifest.json',
  kobold: '/sprites/monsters/kobold-pl/manifest.json',
  dorn: '/sprites/monsters/dorn-pl/manifest.json',
  sapo: '/sprites/monsters/sapo-pl/manifest.json',
  fogo: '/sprites/monsters/fogo-pl/manifest.json',
  morga: '/sprites/monsters/morga-pl/manifest.json',
  armadura: '/sprites/monsters/armadura-pl/manifest.json',
  livro: '/sprites/monsters/livro-pl/manifest.json',
  escriba: '/sprites/monsters/escriba-pl/manifest.json',
};
const SCENE_URL = '/sprites/scenes/masmorra.json';
/** as folhas do foco têm 1,6× mais pixels e são desenhadas numa grade 2× mais fina que a sala (960×540) */
const FOCUS_DETAIL = 1.6;
const FOCUS_DENSITY = 2;
/** as quatro tochas pintadas em `masmorra-focus.webp`, nos pontos da sala; a chama já vem no desenho */
const FOCUS_TORCHES: [number, number][] = [
  [28, 74],
  [141, 72],
  [339, 72],
  [452, 74],
];
const DIGITS = '0123456789-';
/** quanto dura o avanço ou o recuo (o mesmo tempo está no CSS) */
const STEP_MS = 700;
/** as medidas de `masmorra.json`, para os lutadores aparecerem mesmo se a sala não carregar */
const BARE_SCENE: PixelScene = {
  sheet: '',
  width: 480,
  height: 270,
  stands: { hero: [152, 208], enemy: [328, 196] },
};
/** o recorte do `compact`, em px de arte: do herói ao chefe, do número de dano aos pés */
const FOCUS = { centerX: 254, top: 24, width: 288, height: 208 };

const props = defineProps<{
  compact?: boolean;
  cover?: boolean;
  background?: string;
  focusSprites?: boolean;
  /** quest da Aventura na tarefa em foco: na coleta não há monstro, a não ser que o foco seja interrompido */
  quest?: 'gather' | 'hunt';
  /** o foco está pausado: o herói se esconde e espera */
  paused?: boolean;
  /** monstro da região, no lugar do da tarefa */
  monster?: MonsterType;
  /** herói e monstros do PixelLab, numa cena de 480×270 passada em `background` */
  newArt?: boolean;
  familiar?: FamiliarId;
  /** a folha cinzenta do monstro; só existe na arte nova */
  echo?: boolean;
}>();

const combat = useCombatStore();
const player = usePlayerStore();
const fx = useCombatHitFx(combat);
const moments = useFocusMoments();
const frameEl = ref<HTMLElement | null>(null);
const scene = ref<PixelScene>(BARE_SCENE);
const frameWidth = ref(0);
const frameHeight = ref(0);
const zoom = computed(() => {
  if (props.cover && frameWidth.value && frameHeight.value) {
    const widthScale = frameWidth.value / scene.value.width;
    const heightScale = frameHeight.value / scene.value.height;
    // paisagem cobre o quadro; retrato contém a sala para manter herói e inimigo visíveis
    return frameWidth.value >= frameHeight.value
      ? Math.max(widthScale, heightScale)
      : Math.min(widthScale, heightScale);
  }
  const base = props.compact ? FOCUS.width : scene.value.width;
  return Math.max(1, Math.floor(frameWidth.value / base));
});
/** a janela mostrada, em px de arte: a sala inteira, ou o meio dela na largura que couber */
const view = computed(() => {
  const { width, height } = scene.value;
  if (!props.compact) return { x: 0, y: 0, width, height };
  const fits = frameWidth.value ? Math.floor(frameWidth.value / zoom.value) : FOCUS.width;
  const shown = Math.min(width, fits);
  const x = Math.max(0, Math.min(width - shown, FOCUS.centerX - Math.floor(shown / 2)));
  return { x, y: FOCUS.top, width: shown, height: FOCUS.height };
});
const viewportStyle = computed(() => ({
  width: `${props.cover ? frameWidth.value : view.value.width * zoom.value}px`,
  height: `${props.cover ? frameHeight.value : view.value.height * zoom.value}px`,
}));
const arenaStyle = computed(() => ({
  ...(gathering.value ? camera.value : {}),
  width: `${scene.value.width * zoom.value}px`,
  height: `${scene.value.height * zoom.value}px`,
  left: `${props.cover ? (frameWidth.value - scene.value.width * zoom.value) / 2 : -view.value.x * zoom.value}px`,
  top: `${props.cover ? (frameHeight.value - scene.value.height * zoom.value) / 2 : -view.value.y * zoom.value}px`,
  '--z': `${zoom.value}px`,
  ...(props.newArt ? { '--walk': `${foe.value.walkMs}ms` } : {}),
  backgroundImage: props.background
    ? `url(${props.background})`
    : scene.value.sheet
      ? `url(${scene.value.sheet})`
      : 'none',
}));
/** px de tela por px de sprite dos lutadores */
const oldFocus = computed(() => props.focusSprites && !props.newArt);
const spriteZoom = computed(() => (oldFocus.value ? zoom.value / FOCUS_DENSITY : zoom.value));
/** px de tela por px de arte das medidas dos atores (sombra, alturas), que valem para as folhas normais */
const fighterUnit = computed(() => (oldFocus.value ? spriteZoom.value * FOCUS_DETAIL : zoom.value));
// na floresta não há tochas
const torches = computed(() => {
  if (props.quest || props.newArt) return [];
  return props.focusSprites ? FOCUS_TORCHES : (scene.value.torches ?? []);
});
const flames = computed(() => (props.focusSprites || !scene.value.flame ? [] : torches.value));
// brasas saindo das tochas e poeira no ar da área da luta
const motes = computed(() => {
  return [
    ...(torches.value.length ? Array.from({ length: 8 }, (_, i) => i) : []).map((i) => ({
      id: `brasa-${i}`,
      kind: 'ember',
      x: torches.value[i % torches.value.length]![0] + ((i * 3) % 5) - 2,
      y: torches.value[i % torches.value.length]![1] - 10,
      duration: 1.6 + (i % 3) * 0.5,
      delay: -i * 0.45,
    })),
    ...Array.from({ length: 14 }, (_, i) => ({
      id: `poeira-${i}`,
      kind: 'dust',
      x: 40 + ((i * 97) % 280),
      y: 60 + ((i * 53) % 110),
      duration: 4 + (i % 4),
      delay: -i * 0.7,
    })),
  ];
});
let resize: ResizeObserver | null = null;

const monsterType = computed(() => {
  const wanted = props.monster ?? combat.entity?.monsterType;
  return (wanted && wanted in MONSTER_ACTORS ? wanted : 'goblin') as MonsterType;
});
const foe = computed(() => FOES[monsterType.value]);
const enemy = computed(() => {
  const actor = MONSTER_ACTORS[monsterType.value];
  if (!props.newArt) return actor;
  const { chest, head, emoji } = foe.value;
  return { ...actor, chest, head, emoji };
});
const classHero = useClassHero();
const shownFamiliar = useHeroFamiliar(computed(() => props.familiar));
const heroManifestUrl = computed(() => {
  if (props.newArt) return classHero.value;
  return props.focusSprites ? FOCUS_HERO_URL : HERO_URL;
});
const enemyManifestUrl = computed(() => {
  // o Cavaleiro não tem Eco: é ele quem levanta a névoa
  if (props.newArt && props.echo && enemy.value.type !== 'boss')
    return foe.value.manifestUrl.replace(/-p[lx]\//, '-eco/');
  if (props.newArt) return foe.value.manifestUrl;
  return props.focusSprites ? FOCUS_MONSTER_URLS[enemy.value.type] : enemy.value.manifestUrl;
});
const defeated = computed(() => combat.entity?.status === 'defeated' || combat.entity?.currentHp === 0);
const { current: beat, blows } = useCombatChoreography(
  computed(() => (props.paused ? 'IDLE' : combat.state)),
  defeated,
  computed(() => (props.newArt ? scriptsFor(foe.value.walkMs) : SCRIPTS)),
);
const gathering = computed(() => props.quest === 'gather' && combat.state !== 'INTERRUPTED');
const sides = computed(() => (gathering.value ? SIDES.slice(0, 1) : SIDES));
const pops = computed(() => (gathering.value ? [] : fx.damagePops.value));
// na coleta o herói anda de erva em erva (só encenação, ver useGatherDirector)
const gather = useGatherDirector(computed(() => gathering.value && !props.paused));
/** a câmera da colheita: o fundo é ampliado e desliza com o herói, para ele não parecer parado no mesmo lugar */
const CAMERA_ZOOM = 1.3;
const camera = computed(() => {
  const { width, height, stands } = scene.value;
  const margin = ((CAMERA_ZOOM - 1) / 2) * width;
  const feet = (stands.hero[1] / height) * (CAMERA_ZOOM - 1) * height;
  return {
    backgroundSize: `${CAMERA_ZOOM * 100}% ${CAMERA_ZOOM * 100}%`,
    backgroundPosition: `${-(margin + gather.cam.value) * zoom.value}px ${-feet * zoom.value}px`,
    transition: `background-position ${gather.walkMs.value}ms linear`,
  };
});
const walking = computed(
  () => `left ${gather.walkMs.value}ms linear, top ${gather.walkMs.value}ms linear`,
);
const heroAction = computed(() => {
  if (props.paused && !defeated.value) return 'hide';
  if (!gathering.value) return beat.value.hero;
  return defeated.value ? 'victory' : gather.action.value;
});
// a arte antiga não tem ciclo de caminhada (avança aos pulinhos); a nova corre e recua de costas
const marching = ref(false);
let marchTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  () => beat.value.enemyAt,
  () => {
    marching.value = true;
    clearTimeout(marchTimer);
    marchTimer = setTimeout(() => (marching.value = false), props.newArt ? foe.value.walkMs : STEP_MS);
  },
);
const monsterAction = computed(() => {
  if (!props.newArt || !marching.value || beat.value.enemy !== 'idle') return beat.value.enemy;
  return beat.value.enemyAt === 1 ? 'run' : 'flee';
});

/** atrás do herói e um pouco à frente dos pés dele; na coleta, vai junto */
const familiarSpot = computed((): [number, number] => {
  const [x, y] = scene.value.stands.hero;
  const moved = gathering.value ? gather.hero.value : { x: 0, y: 0 };
  const slid = gathering.value ? gather.cam.value : 0;
  return [x + moved.x - slid - 52, y + moved.y + 4];
});

/** posição em pixels da cena (com deslocamento em pixels de arte) → estilo em pixels de tela */
function at(point: [number, number], dx = 0, dy = 0): Record<string, string> {
  return { left: `${(point[0] + dx) * zoom.value}px`, top: `${(point[1] + dy) * zoom.value}px` };
}

/** os momentos do foco ficam sobre o herói parado, não onde ele estiver golpeando */
const MOMENT_CLASS = { flow: 'fluxo', shield: 'escudo', crit: 'critico', opening: 'abertura' } as const;

/** o Fluxo e o escudo ficam no herói parado; o crítico e a Abertura, em quem leva o golpe */
function momentSpot(kind: FocusMoment, dy: number): Record<string, string> {
  const onFoe = kind === 'crit' || kind === 'opening';
  return at(onFoe ? scene.value.stands.enemy : scene.value.stands.hero, 0, onFoe ? dy - 10 : dy);
}

defineExpose({ showMoment: moments.show });

/** um ponto junto de um lutador, onde ele estiver agora, com o deslocamento na escala do sprite dele */
function near(side: (typeof SIDES)[number], dx: number, dy: number): Record<string, string> {
  const scale = fighterUnit.value / zoom.value;
  const { hero, enemy: other } = scene.value.stands;
  // até onde se avança: a distância entre os dois, menos o alcance do golpe
  const reach = props.newArt ? foe.value.reach[side] : enemy.value.reach;
  const run = Math.max(0, other[0] - hero[0] - reach * scale);
  if (gathering.value && side === 'hero') {
    return at(
      hero,
      gather.hero.value.x - gather.cam.value + dx * scale,
      gather.hero.value.y + dy * scale,
    );
  }
  const moved = side === 'hero' ? beat.value.heroAt * run : -beat.value.enemyAt * run;
  return at(scene.value.stands[side], moved + dx * scale, dy * scale);
}

function glyphs(text: string): number[] {
  return [...text].map((ch) => DIGITS.indexOf(ch === '−' ? '-' : ch)).filter((i) => i >= 0);
}

function fit() {
  frameWidth.value = frameEl.value?.clientWidth ?? 0;
  frameHeight.value = frameEl.value?.clientHeight ?? 0;
}

onMounted(async () => {
  try {
    const res = await fetch(SCENE_URL);
    if (res.ok) scene.value = (await res.json()) as PixelScene;
  } catch {
    scene.value = BARE_SCENE;
  }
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
