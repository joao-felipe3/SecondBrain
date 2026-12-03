<template>
  <div class="mural-props" :class="{ 'is-disabled': disabled }" aria-hidden="true">
    <!--
      Objetos das laterais do mural: tochas que apagam e reacendem, espadas que saem do suporte e o escudo
      que se solta da parede com um tranco. Só enfeite: sem foco e fora do leitor de tela. As imagens ficam sob as chamas; as áreas
      de mouse (`.hit`) ficam acima do quadro, mas só onde não há folhas.
    -->
    <div
      v-for="torch in TORCHES"
      :key="torch.side"
      class="torch"
      :class="{ 'is-out': torches[torch.side].out, 'is-small': torch.side === 'back' }"
      :data-prop="`torch-${torch.side}`"
    >
      <img class="art torch-out" :src="torch.src" :style="torch.box" alt="" />
      <span class="mouth embers" :style="torch.mouth" />
      <span class="mouth smoke" :style="torch.mouth">
        <i v-for="n in 6" :key="n" :style="{ '--n': n }" />
      </span>
      <span class="mouth sparks" :style="torch.mouth">
        <i v-for="n in 7" :key="n" :style="{ '--n': n }" />
      </span>
      <div
        class="hit is-clickable"
        :style="torch.hit"
        @mouseenter="emit('torch-hover', torch.side, true)"
        @mouseleave="emit('torch-hover', torch.side, false)"
        @click="toggleTorch(torch.side)"
      />
    </div>

    <div
      v-for="(sword, i) in SWORDS"
      :key="i"
      class="sword"
      :class="{ 'is-lifted': lifted.has(i) }"
      :data-prop="`sword-${i + 1}`"
    >
      <img class="art sword-plate" :src="sword.plateSrc" :style="sword.plate" alt="" />
      <!-- janela com folga em cima para a espada subir; embaixo ela some atrás do caixote -->
      <div class="sword-window" :style="sword.window">
        <!-- a sombra sobe junto, na parede: a máscara não a deixa cair sobre as espadas vizinhas -->
        <div class="shadow-wall" :style="sword.wall">
          <img class="art sword-shadow" :src="sword.shadowSrc" :style="sword.shadow" alt="" />
        </div>
        <img
          class="art sword-blade"
          :src="sword.src"
          :style="sword.blade"
          alt=""
          @animationend="lifted.delete(i)"
        />
      </div>
      <div class="glint" :style="sword.hit" />
      <span class="clash" :style="sword.guard">
        <i v-for="n in 5" :key="n" :style="{ '--n': n }" />
      </span>
      <div class="hit is-clickable" :style="sword.hit" @click="liftSword(i)" />
    </div>

    <div class="shield" :class="{ 'is-dim': torches.left.out }" data-prop="shield">
      <img class="art shield-plate" :src="muralSpriteUrl('shield-plate')" :style="SHIELD.plate" alt="" />
      <div class="shield-window" :style="SHIELD.window">
        <img
          class="art shield-shadow"
          :src="muralSpriteUrl('shield-shadow')"
          :style="SHIELD.shadow"
          alt=""
        />
        <img class="art shield-face" :src="muralSpriteUrl('shield')" :style="SHIELD.face" alt="" />
      </div>
      <div class="hit" :style="SHIELD.hit" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive } from 'vue';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import {
  boxStyle,
  shapeClip,
  type LibraryBox,
  type LibraryPoint,
} from '~/composables/scene/useLibraryProps';
import {
  MURAL_SPRITES,
  SWORD_LIFT,
  TORCH_SHAPES,
  TORCH_SIDES,
  muralHit,
  muralPoint,
  muralSpriteUrl,
  type TorchSide,
  type TorchStates,
} from '~/features/tasks/composables/useMuralProps';
import { tasksStageStyle } from '~/features/tasks/composables/useTasksScene';

const props = defineProps<{
  torches: TorchStates;
  /** com uma folha aberta os objetos não respondem */
  disabled?: boolean;
}>();

const emit = defineEmits<{
  (e: 'torch-hover', side: TorchSide, hover: boolean): void;
  (e: 'torch-toggle', side: TorchSide): void;
}>();

const { playSwordDrawSound, playTorchOutSound, playTorchLightSound } = useGuildAudio();

const TORCHES = TORCH_SIDES.map((side) => {
  const sprite = MURAL_SPRITES.torches[side];
  return {
    side,
    src: muralSpriteUrl(`torch-${side}-out`),
    box: tasksStageStyle(sprite),
    mouth: muralPoint(sprite.mouthX, sprite.mouthY),
    hit: muralHit(TORCH_SHAPES[side]),
  };
});

/** Peça que sobe: a posição na janela e quanto desloca, em % da própria altura. */
function rising(box: LibraryBox, parent: LibraryBox): Record<string, string> {
  return { ...boxStyle(box, parent), '--lift': `${((-SWORD_LIFT / box.h) * 100).toFixed(3)}%` };
}

const SWORDS = MURAL_SPRITES.swords.map(({ sword, plate, shadow, wall, cover, outline }, i) => {
  const top = sword.y - SWORD_LIFT - 50;
  const window = {
    x: shadow.x,
    y: top,
    w: Math.max(sword.x + sword.w, shadow.x + shadow.w) - shadow.x,
    h: (cover ?? sword.y + sword.h) - top,
  };
  const guardY = sword.y + 300;
  const mask = `url('${muralSpriteUrl(`sword-${i + 1}-wall`)}')`;
  return {
    src: muralSpriteUrl(`sword-${i + 1}`),
    plateSrc: muralSpriteUrl(`sword-${i + 1}-plate`),
    shadowSrc: muralSpriteUrl(`sword-${i + 1}-shadow`),
    plate: tasksStageStyle(plate),
    window: tasksStageStyle(window),
    wall: { ...boxStyle(wall, window), maskImage: mask, WebkitMaskImage: mask },
    shadow: rising(shadow, wall),
    blade: rising(sword, window),
    hit: muralHit(outline as LibraryPoint[]),
    guard: muralPoint(sword.x + sword.w / 2, guardY),
  };
});

const shield = MURAL_SPRITES.shield;
// janela com folga para o escudo crescer e fazer sombra; à direita ela acaba no poste
const SHIELD_ROOM = 130;
const shieldWindow = {
  x: shield.x - SHIELD_ROOM,
  y: shield.y - SHIELD_ROOM,
  w: shield.edge - shield.x + SHIELD_ROOM,
  h: shield.h + 2 * SHIELD_ROOM,
};
// a sombra do escudo cai na parede, não sobre as pontas das espadas: a janela contorna cada uma
const bottom = shieldWindow.y + shieldWindow.h;
const swordTips = MURAL_SPRITES.swords
  .map(({ outline }) => {
    const top = Math.min(...outline.map(([, y]) => y!));
    return (outline as LibraryPoint[]).filter(([, y]) => y < top + 75).sort((a, b) => b[0] - a[0]);
  })
  .sort((a, b) => b[0]![0] - a[0]![0]);
const shieldWindowShape: LibraryPoint[] = [
  [shieldWindow.x, shieldWindow.y],
  [shield.edge, shieldWindow.y],
  [shield.edge, bottom],
  ...swordTips.flatMap((tip): LibraryPoint[] => [
    [tip[0]![0], bottom],
    ...tip,
    [tip[tip.length - 1]![0], bottom],
  ]),
  [shieldWindow.x, bottom],
];

/** Camada dentro da janela, que cresce a partir da borda do poste, a meia altura do escudo. */
function onShield(box: { x: number; y: number; w: number; h: number }): Record<string, string> {
  const x = ((shield.pivotX - box.x) / box.w) * 100;
  const y = ((shield.pivotY - box.y) / box.h) * 100;
  return { ...boxStyle(box, shieldWindow), transformOrigin: `${x.toFixed(2)}% ${y.toFixed(2)}%` };
}

const SHIELD = {
  plate: tasksStageStyle(shield.plate),
  window: {
    ...tasksStageStyle(shieldWindow),
    clipPath: shapeClip(shieldWindowShape, shieldWindow),
  },
  face: onShield(shield),
  shadow: onShield(shield.shadow),
  hit: muralHit(shield.outline as LibraryPoint[]),
};

const lifted = reactive(new Set<number>());

function liftSword(index: number) {
  if (lifted.has(index)) return;
  lifted.add(index);
  playSwordDrawSound();
}

function toggleTorch(side: TorchSide) {
  if (props.torches[side].out) playTorchLightSound();
  else playTorchOutSound();
  emit('torch-toggle', side);
}
</script>

<!--
  Sem trava de prefers-reduced-motion, como as chamas: no Windows com "efeitos de animação" desligados o
  navegador reporta reduce e nada disto apareceria.
-->
<style scoped>
/*
 * Sem z-index próprio: as imagens ficam sob as chamas e as áreas de mouse sobem sozinhas.
 * Sem overflow escondido: a pintura passa das bordas do palco em janelas que não são 16:9, e a espada
 * da ponta fica metade para fora dele. Quem recorta na borda da tela é o `.mural-viewport`.
 */
.mural-props {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.art {
  position: absolute;
  max-width: none;
  user-select: none;
  opacity: 0;
  transition: opacity 0.12s ease;
}

.hit {
  position: absolute;
  z-index: 4;
  pointer-events: auto;
}

.is-clickable {
  cursor: pointer;
}

.is-disabled .hit {
  pointer-events: none;
}

/* ---------- Tochas ---------- */
.torch-out {
  transition: opacity 0.45s ease;
}

.torch.is-out .torch-out {
  opacity: 1;
}

.mouth {
  position: absolute;
  width: 0;
  height: 0;
}

/* a tocha pequena solta menos fumaça, brasas e faíscas */
.torch.is-small .mouth {
  scale: 0.55;
}

.embers::after {
  content: '';
  position: absolute;
  left: -1.1cqw;
  top: -0.5cqw;
  width: 2.2cqw;
  height: 1cqw;
  border-radius: 50%;
  background: radial-gradient(
    ellipse,
    rgba(255, 106, 28, 0.75) 0%,
    rgba(255, 70, 10, 0.25) 45%,
    transparent 72%
  );
  mix-blend-mode: screen;
  opacity: 0;
}

.is-out .embers::after {
  animation: ember 2.2s ease-in-out 0.4s infinite;
}

@keyframes ember {
  0%,
  100% {
    opacity: 0.35;
  }
  45% {
    opacity: 0.9;
  }
  70% {
    opacity: 0.55;
  }
}

.smoke i {
  position: absolute;
  left: calc(var(--n) * 0.14cqw - 0.9cqw);
  top: -1.2cqw;
  width: 1.2cqw;
  height: 1.2cqw;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(196, 186, 178, 0.6) 0%, transparent 68%);
  opacity: 0;
}

/* um sopro de fumaça ao apagar, que vai se desfazendo */
.is-out .smoke i {
  animation: puff 2.4s ease-out 2;
  animation-delay: calc(var(--n) * 0.22s);
}

@keyframes puff {
  0% {
    opacity: 0;
    transform: translate(0, 0) scale(0.35);
  }
  18% {
    opacity: 0.85;
  }
  100% {
    opacity: 0;
    transform: translate(calc(var(--n) * 0.28cqw - 0.6cqw), -5.5cqw) scale(2.1);
  }
}

.sparks i {
  position: absolute;
  left: calc(var(--n) * 0.32cqw - 1.4cqw);
  top: -1cqw;
  width: 0.22cqw;
  height: 0.22cqw;
  min-width: 2px;
  min-height: 2px;
  border-radius: 50%;
  background: #ffd98a;
  box-shadow: 0 0 0.35cqw #ff8c1a;
  opacity: 0;
}

.torch:not(.is-out):hover .sparks i {
  animation: spark 1.15s ease-out infinite;
  animation-delay: calc(var(--n) * -0.17s);
}

@keyframes spark {
  0% {
    opacity: 0;
    transform: translate(0, 0);
  }
  20% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(calc(var(--n) * 0.34cqw - 1.35cqw), calc(-3.5cqw - var(--n) * 0.35cqw));
  }
}

/* ---------- Espadas ---------- */
.sword-window,
.shield-window {
  position: absolute;
  overflow: hidden;
}

.sword.is-lifted .art {
  opacity: 1;
}

.sword.is-lifted .sword-blade,
.sword.is-lifted .sword-shadow {
  animation: draw 1.25s cubic-bezier(0.3, 0.7, 0.3, 1) both;
}

.shadow-wall {
  position: absolute;
  mask-size: 100% 100%;
  -webkit-mask-size: 100% 100%;
}

/* sobe, segura um instante e cai de volta no suporte com um pequeno quique */
@keyframes draw {
  0% {
    transform: translateY(0);
  }
  28% {
    transform: translateY(var(--lift));
  }
  38% {
    transform: translateY(calc(var(--lift) * 0.93)) rotate(-0.5deg);
  }
  55% {
    transform: translateY(calc(var(--lift) * 0.98)) rotate(0.35deg);
  }
  78% {
    transform: translateY(0);
  }
  86% {
    transform: translateY(calc(var(--lift) * 0.07));
  }
  100% {
    transform: translateY(0);
  }
}

.glint {
  position: absolute;
  background: linear-gradient(160deg, transparent 44%, rgba(255, 244, 214, 0.75) 50%, transparent 56%) 0
    100% / 100% 300% no-repeat;
  mix-blend-mode: screen;
  opacity: 0;
}

.sword:hover .glint {
  opacity: 1;
  animation: glint 1.6s ease-in-out infinite;
}

.sword.is-lifted .glint {
  opacity: 0;
}

@keyframes glint {
  0% {
    background-position: 0 100%;
  }
  70%,
  100% {
    background-position: 0 0;
  }
}

/* faíscas no cabo quando a espada bate de volta */
.clash {
  position: absolute;
  width: 0;
  height: 0;
}

.clash i {
  position: absolute;
  width: 0.9cqw;
  height: 0.9cqw;
  margin: -0.45cqw;
  background:
    radial-gradient(ellipse 50% 8% at 50% 50%, #fff6d6 0%, transparent 100%),
    radial-gradient(ellipse 8% 50% at 50% 50%, #fff6d6 0%, transparent 100%);
  mix-blend-mode: screen;
  opacity: 0;
}

.sword.is-lifted .clash i {
  animation: clash 0.5s ease-out 0.95s both;
}

@keyframes clash {
  0% {
    opacity: 0;
    transform: translate(0, 0) scale(0.3);
  }
  30% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(calc(var(--n) * 1cqw - 3cqw), calc(var(--n) * -0.3cqw)) scale(1);
  }
}

/* ---------- Escudo ---------- */
/*
 * Solta-se um pouco da parede, crescendo a partir da borda do poste (nada se mexe para o lado ali, então
 * não aparece a parte que a pintura não tem). A volta é suave, e só então a camada some.
 */
.shield-plate {
  transition: opacity 0.12s ease 0.3s;
}

.shield-face,
.shield-shadow {
  transition:
    transform 0.3s ease,
    opacity 0.12s ease 0.3s;
}

.shield:hover .art {
  opacity: 1;
  transition-delay: 0s;
}

.shield:hover .shield-face,
.shield:hover .shield-shadow {
  transition:
    transform 0.5s cubic-bezier(0.34, 2.2, 0.5, 1),
    opacity 0.12s ease;
}

.shield:hover .shield-face {
  transform: translateY(-1.1%) scale(1.045);
}

/* a sombra cresce junto e, com o escudo solto da parede, afasta-se um pouco */
.shield:hover .shield-shadow {
  transform: translate(-0.18cqw, 0.08cqw) scale(1.045);
}

/* com a tocha vizinha apagada, o escudo também escurece */
.shield.is-dim .shield-plate,
.shield.is-dim .shield-window {
  filter: brightness(0.78) saturate(0.9);
}
</style>
