<template>
  <!-- Prova da direção de arte de 12/12/2026 (Project/FASE-10-ARTE-DIRECAO.md): o combate em pixel art, com a sala,
       os atores e os efeitos na mesma grade, ampliados por um inteiro para os pixels não borrarem. -->
  <div ref="frameEl" class="pixel-arena-frame">
    <div
      v-if="scene"
      class="pixel-arena"
      :class="{ 'is-shaking': fx.arenaShake.value }"
      :style="{
        width: `${scene.width * zoom}px`,
        height: `${scene.height * zoom}px`,
        '--z': `${zoom}px`,
        backgroundImage: `url(${scene.sheet})`,
      }"
    >
      <!-- chama das tochas (o suporte já está na cena) -->
      <span
        v-for="(torch, i) in scene.flame ? (scene.torches ?? []) : []"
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
      <div
        v-for="side in SIDES"
        :key="side"
        class="pixel-fighter"
        :class="[
          `is-${side}`,
          side === 'enemy' ? `is-${enemy.type}` : null,
          {
            'is-struck': side === 'enemy' && fx.monsterStruck.value,
            'is-hurt': side === 'hero' && fx.heroHurt.value,
          },
        ]"
        :style="at(scene.stands[side])"
      >
        <span class="pixel-shadow" />
        <ActionSpritePlayer
          :manifest-url="side === 'hero' ? HERO_URL : enemy.url"
          :action="side === 'hero' ? heroAction : monsterAction"
          :zoom="zoom"
          :flip="side === 'enemy'"
          :size="48"
          fallback-mode="emoji"
          :fallback-emoji="side === 'hero' ? '🧙' : enemy.emoji"
          force-motion
        />
      </div>

      <!-- efeitos por ação do herói (defesa, corrida/fuga, vitória) -->
      <span
        v-if="heroAction === 'defend'"
        class="pixel-fx is-shield is-loop"
        :style="{ ...at(scene.stands.hero, 14, -32), '--frames': 6, '--size': 36 }"
      />
      <span
        v-if="heroAction === 'flee' || heroAction === 'run'"
        class="pixel-fx is-dust is-loop"
        :style="{ ...at(scene.stands.hero, -8, -8), '--frames': 5, '--size': 24 }"
      />
      <span
        v-if="heroAction === 'victory'"
        class="pixel-fx is-aura is-loop"
        :style="{ ...at(scene.stands.hero, 0, -34), '--frames': 6, '--size': 36 }"
      />
      <span
        v-if="enemy.type === 'boss' && combat.gateReasons.length > 0"
        class="pixel-gate-lock"
        :style="at(scene.stands.enemy, 0, -enemy.head - 8)"
      >
        🔒 Portão selado
      </span>

      <!-- cada golpe: arco e faísca sobre o inimigo, e o número subindo -->
      <template v-for="pop in fx.damagePops.value" :key="pop.id">
        <span
          class="pixel-fx is-slash"
          :style="{ ...at(scene.stands.enemy, -14, -enemy.chest - 4), '--frames': 6, '--size': 48 }"
        />
        <span
          class="pixel-fx is-spark"
          :style="{
            ...at(scene.stands.enemy, 5, -enemy.chest + (pop.id % 3) * 5),
            '--frames': 5,
            '--size': 24,
          }"
        />
        <span
          class="pixel-number"
          :class="{ 'is-crit': pop.crit }"
          :style="at(scene.stands.enemy, pop.drift / 3, -enemy.head)"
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
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import ActionSpritePlayer from '~/features/hero/components/ActionSpritePlayer.vue';
import { actorForCombat } from '~/features/hero/composables/heroActor';
import { monsterActionForCombat } from '~/features/hero/composables/monsterActors';
import { useCombatHitFx } from '~/features/hero/composables/useCombatHitFx';
import { useCombatStore } from '~/stores/combat';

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
const SCENE_URL = '/sprites/scenes/masmorra.json';
const DIGITS = '0123456789-';

const combat = useCombatStore();
const fx = useCombatHitFx(combat);
const frameEl = ref<HTMLElement | null>(null);
const scene = ref<PixelScene | null>(null);
const zoom = ref(2);
// brasas saindo das tochas da cena (masmorra.json) e poeira no ar da área da luta
const motes = computed(() => {
  const torches = scene.value?.torches ?? [];
  return [
    ...(torches.length ? Array.from({ length: 8 }, (_, i) => i) : []).map((i) => ({
      id: `brasa-${i}`,
      kind: 'ember',
      x: torches[i % torches.length]![0] + ((i * 3) % 5) - 2,
      y: torches[i % torches.length]![1] - 10,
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

// monstros que já têm a versão em pixel art; os outros aparecem como goblin. `chest`: altura onde o golpe acerta;
// `head`: altura do número de dano (px de arte acima dos pés)
const ENEMIES = {
  goblin: { url: '/sprites/monsters/goblin-px/manifest.json', emoji: '👺', chest: 36, head: 100 },
  golem: { url: '/sprites/monsters/golem-px/manifest.json', emoji: '🪨', chest: 52, head: 122 },
  slime: { url: '/sprites/monsters/slime-px/manifest.json', emoji: '🟢', chest: 20, head: 56 },
  boss: { url: '/sprites/monsters/knight-px/manifest.json', emoji: '🛡️', chest: 76, head: 150 },
} as const;
const enemy = computed(() => {
  const wanted = combat.entity?.monsterType;
  const type = (wanted && wanted in ENEMIES ? wanted : 'goblin') as keyof typeof ENEMIES;
  return { type, ...ENEMIES[type] };
});
const defeated = computed(() => combat.entity?.status === 'defeated' || combat.entity?.currentHp === 0);
const heroAction = computed(() => (defeated.value ? 'victory' : actorForCombat(combat.state).action));
const monsterAction = computed(() =>
  defeated.value ? 'defeat' : monsterActionForCombat(enemy.value.type, combat.state),
);

/** posição em pixels da cena (com deslocamento em pixels de arte) → estilo em pixels de tela */
function at(point: [number, number], dx = 0, dy = 0): Record<string, string> {
  return { left: `${(point[0] + dx) * zoom.value}px`, top: `${(point[1] + dy) * zoom.value}px` };
}

function glyphs(text: string): number[] {
  return [...text].map((ch) => DIGITS.indexOf(ch === '−' ? '-' : ch)).filter((i) => i >= 0);
}

function fit() {
  const width = frameEl.value?.clientWidth ?? 0;
  if (scene.value && width > 0) zoom.value = Math.max(1, Math.floor(width / scene.value.width));
}

onMounted(async () => {
  try {
    const res = await fetch(SCENE_URL);
    if (res.ok) scene.value = (await res.json()) as PixelScene;
  } catch {
    scene.value = null;
  }
  fit();
  if (typeof ResizeObserver !== 'undefined' && frameEl.value) {
    resize = new ResizeObserver(fit);
    resize.observe(frameEl.value);
  }
});

onBeforeUnmount(() => resize?.disconnect());
</script>

<style scoped>
.pixel-arena-frame {
  width: 100%;
}
.pixel-arena {
  position: relative;
  overflow: hidden;
  background-size: 100% 100%;
  image-rendering: pixelated;
  border-radius: 4px;
}
.pixel-flame {
  position: absolute;
  z-index: 2;
  background-repeat: no-repeat;
  image-rendering: pixelated;
  pointer-events: none;
  animation: px-flame 0.45s steps(3) infinite;
}
@keyframes px-flame {
  to {
    background-position-x: var(--strip);
  }
}
.pixel-mote {
  position: absolute;
  z-index: 3;
  width: var(--z);
  height: var(--z);
  pointer-events: none;
  animation-iteration-count: infinite;
  animation-timing-function: steps(12);
}
.pixel-mote.is-ember {
  background: #ffc56b;
  animation-name: px-ember;
}
.pixel-mote.is-dust {
  background: #dfe8ff;
  animation-name: px-dust;
}
.pixel-fighter {
  position: absolute;
  display: flex;
  line-height: 0; /* sem a folga da linha de texto: a base da caixa é a linha dos pés */
  transform: translate(-50%, -100%);
}
.pixel-fighter.is-hero {
  z-index: 2;
}
.pixel-fighter.is-enemy {
  z-index: 1;
}
.pixel-fighter.is-boss .pixel-shadow,
.pixel-fighter.is-golem .pixel-shadow {
  width: calc(var(--z) * 46);
  height: calc(var(--z) * 11);
  bottom: calc(var(--z) * -4);
}

.pixel-fighter.is-slime .pixel-shadow {
  width: calc(52px * var(--z));
  height: calc(9px * var(--z));
  bottom: calc(-3px * var(--z));
}
.pixel-shadow {
  position: absolute;
  left: 50%;
  bottom: calc(var(--z) * -2);
  width: calc(var(--z) * 22);
  height: calc(var(--z) * 6);
  transform: translateX(-50%);
  border-radius: 50%;
  background: rgba(8, 6, 10, 0.5);
}
.pixel-fighter.is-struck :deep(.sprite-stack) {
  animation: px-struck 0.24s steps(2) both;
}
.pixel-fighter.is-hurt :deep(.sprite-stack) {
  animation: px-hurt 0.3s steps(3) both;
}
.pixel-arena.is-shaking {
  animation: px-shake 0.3s steps(4) both;
}

.pixel-fx {
  position: absolute;
  z-index: 3;
  width: calc(var(--size) * var(--z));
  height: calc(var(--size) * var(--z));
  transform: translate(-50%, -50%);
  background-repeat: no-repeat;
  background-size: calc(var(--frames) * var(--size) * var(--z)) calc(var(--size) * var(--z));
  image-rendering: pixelated;
  pointer-events: none;
  animation: px-play 0.3s steps(var(--frames)) forwards;
}
.pixel-fx.is-slash {
  background-image: url('/sprites/vfx/slash.webp');
  transform: translate(-50%, -50%) scaleX(-1); /* o arco abre para o lado do herói */
}
.pixel-fx.is-spark {
  background-image: url('/sprites/vfx/spark.webp');
  animation-delay: 0.08s;
  opacity: 0;
  animation-name: px-play-delayed;
}
.pixel-fx.is-loop {
  animation-iteration-count: infinite;
  animation-duration: 0.5s;
}
.pixel-fx.is-shield {
  background-image: url('/sprites/vfx/shield.webp');
}
.pixel-fx.is-dust {
  background-image: url('/sprites/vfx/dust.webp');
}
.pixel-fx.is-aura {
  background-image: url('/sprites/vfx/aura.webp');
  animation-duration: 0.65s;
}
.pixel-gate-lock {
  position: absolute;
  z-index: 4;
  transform: translateX(-50%);
  padding: 2px 6px;
  border-radius: 4px;
  background: rgba(20, 12, 16, 0.85);
  border: 1px solid rgba(245, 158, 11, 0.65);
  color: #fde68a;
  font-size: 0.68rem;
  font-weight: 700;
  white-space: nowrap;
  pointer-events: none;
}

.pixel-number {
  position: absolute;
  z-index: 4;
  display: flex;
  transform: translateX(-50%);
  animation: px-rise 0.9s steps(9) forwards;
}
.pixel-number.is-crit {
  animation-duration: 1.2s;
}
/* o algarismo é desenhado com pixels de 2×: número grande e legível, como nos jogos do gênero */
.pixel-number {
  --g: calc(var(--z) * 2);
}
.pixel-glyph {
  width: calc(7 * var(--g));
  height: calc(9 * var(--g));
  margin-right: calc(-1 * var(--g));
  background-image: url('/sprites/vfx/digits.webp');
  background-size: calc(77 * var(--g)) calc(18 * var(--g));
  image-rendering: pixelated;
}

@keyframes px-ember {
  0% {
    opacity: 0;
    translate: 0 0;
  }
  15% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    translate: calc(3 * var(--z)) calc(-24 * var(--z));
  }
}
@keyframes px-dust {
  0%,
  100% {
    opacity: 0;
    translate: 0 0;
  }
  50% {
    opacity: 0.8;
    translate: calc(4 * var(--z)) calc(-6 * var(--z));
  }
}
@keyframes px-play {
  from {
    background-position: 0 0;
  }
  to {
    background-position: calc(-1 * var(--frames) * var(--size) * var(--z)) 0;
  }
}
@keyframes px-play-delayed {
  0% {
    opacity: 1;
    background-position: 0 0;
  }
  99% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    background-position: calc(-1 * var(--frames) * var(--size) * var(--z)) 0;
  }
}
@keyframes px-rise {
  0% {
    opacity: 1;
    translate: 0 0;
  }
  70% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    translate: 0 calc(-12 * var(--z));
  }
}
@keyframes px-struck {
  0% {
    filter: brightness(3) saturate(0);
  }
  100% {
    filter: none;
  }
}
@keyframes px-hurt {
  0% {
    filter: sepia(1) saturate(4) hue-rotate(-30deg);
    translate: calc(-2 * var(--z)) 0;
  }
  100% {
    filter: none;
    translate: 0 0;
  }
}
@keyframes px-shake {
  0%,
  100% {
    translate: 0 0;
  }
  33% {
    translate: calc(-2 * var(--z)) var(--z);
  }
  66% {
    translate: calc(2 * var(--z)) calc(-1 * var(--z));
  }
}
</style>
