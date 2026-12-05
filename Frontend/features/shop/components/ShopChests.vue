<template>
  <!--
    Os quatro baús da Taverna guardam a Biblioteca de loot. Parados, vale a pintura. Com o mouse em cima, o modelo
    3D assume (como a esfera do Calendário): chacoalha e fica de tampa entreaberta, com a luz do ouro escapando. No
    clique, segue em 3D: treme, a fechadura salta, a tampa abre, sobe o facho dourado e as moedas pulam; então a
    biblioteca abre. Quando ela fecha, a tampa cai e a pintura volta. Sem WebGL, o recorte pintado chacoalha e um
    fio de luz escapa pela fresta.
  -->
  <div class="shop-chests">
    <div
      v-for="c in CHESTS"
      :key="c.name"
      class="chest"
      :class="{
        'is-rattling': rattling === c.name,
        'is-open': active === c.name,
        'is-model': modelChest === c.name,
        'is-shown': modelChest === c.name && modelShown,
        'is-hover': hovered === c.name,
      }"
      :data-chest="c.name"
    >
      <img
        v-show="rattling === c.name || active === c.name || modelChest === c.name"
        class="plate"
        :src="c.plateSrc"
        :style="c.plateStyle"
        alt=""
        draggable="false"
      />
      <img
        class="art"
        :src="c.src"
        :style="c.style"
        alt=""
        draggable="false"
        @animationend="rattling = rattling === c.name && active !== c.name ? null : rattling"
      />
    </div>

    <ShopChest3D
      ref="model"
      :chests="SPRITES.chests"
      @unavailable="webgl = false"
      @slam="playChestCloseSound()"
      @closed="onClosed"
    />

    <!-- a luz da fresta fica por cima do 3D: escapa pela tampa entreaberta do modelo (ou do recorte, sem WebGL) -->
    <div
      v-for="c in CHESTS"
      :key="`seam-${c.name}`"
      class="seam"
      :class="{ 'is-lit': hovered === c.name && active !== c.name }"
      :style="c.seamStyle"
      :data-chest-seam="c.name"
    />

    <ShopLootFx
      ref="fx"
      :chest="activeChest?.box ?? null"
      :mouth="activeChest?.mouth ?? null"
      :lit="lit"
    />

    <button
      v-for="c in CHESTS"
      :key="`hit-${c.name}`"
      type="button"
      class="hit"
      :style="c.style"
      :title="TOOLTIP"
      :aria-label="TOOLTIP"
      :data-chest-hit="c.name"
      @mouseenter="hover(c.name)"
      @mouseleave="unhover(c.name)"
      @focus="hover(c.name)"
      @blur="unhover(c.name)"
      @click="openChest(c.name)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { identity } from '~/composables/scene/meshMath';
import {
  originIn,
  shopBoxStyle,
  shopSpriteUrl,
  type ArtBox,
} from '~/features/shop/composables/useShopScene';
import {
  CHEST_OPEN,
  chestGeometry,
  projectChest,
  type ChestSpec,
} from '~/features/shop/composables/useChest';
import sprites from '~/features/shop/data/shop-sprites.json';
import ShopChest3D from '~/features/shop/components/ShopChest3D.vue';
import ShopLootFx from '~/features/shop/components/ShopLootFx.vue';

const props = defineProps<{ libraryOpen: boolean }>();
const emit = defineEmits<{ (e: 'open-library', chest: string): void }>();

const TOOLTIP = '🗝️ Baú de loot: as lições que você guardou';
const SPRITES = sprites as unknown as { chests: Record<string, ChestSpec> };

const { playChestRattleSound, playChestOpenSound, playChestCloseSound } = useGuildAudio();

/** fresta entre a tampa e o corpo: da quina da frente à ponta do lado à vista */
function seamBox(spec: ChestSpec): ArtBox {
  const x0 = Math.min(spec.front[0]!, spec.front[0]! + spec.side);
  const x1 = Math.max(spec.front[0]! + spec.frontW, spec.front[0]! + spec.frontW + spec.side);
  const y = spec.front[1]! - spec.bodyH;
  return { x: x0 - 10, y: y - 22, w: x1 - x0 + 20, h: 44 };
}

const CHESTS = Object.entries(SPRITES.chests).map(([name, spec]) => {
  const g = chestGeometry(spec);
  const mouth = projectChest(g, identity(), [0, g.bodyH, 0]);
  return {
    name,
    src: shopSpriteUrl(`chest-${name}`),
    plateSrc: shopSpriteUrl(`chest-${name}-plate`),
    // o chacoalho gira em volta do meio do fundo (onde o baú apoia)
    style: {
      ...shopBoxStyle(spec),
      transformOrigin: originIn(
        spec,
        spec.front[0]! + spec.frontW / 2 - spec.x,
        spec.front[1]! - spec.y,
      ),
    },
    plateStyle: shopBoxStyle(spec.plate),
    seamStyle: shopBoxStyle(seamBox(spec)),
    box: { x: spec.x, y: spec.y, w: spec.w, h: spec.h },
    mouth: { x: mouth.x, y: mouth.y },
  };
});

const model = ref<InstanceType<typeof ShopChest3D> | null>(null);
const fx = ref<InstanceType<typeof ShopLootFx> | null>(null);
const webgl = ref(true);
const hovered = ref<string | null>(null);
const rattling = ref<string | null>(null);
/** baú aberto (ou abrindo); null quando todos estão fechados */
const active = ref<string | null>(null);
/** o modelo 3D está desenhando o baú ativo (a pintura dele some) */
const model3d = ref(false);
const lit = ref(false);
const activeChest = computed(() => CHESTS.find((c) => c.name === active.value) ?? null);
/** baú que o canvas 3D ocupa (hover ou abertura): a placa esconde a pintura e o recorte some quando o 3D aparece */
const modelChest = computed(() => model.value?.active ?? null);
const modelShown = computed(() => !!model.value?.visible);

let timers: ReturnType<typeof setTimeout>[] = [];
const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));

function hover(name: string) {
  hovered.value = name;
  if (active.value) return;
  // com WebGL o modelo assume já no hover; sem ele, o recorte pintado chacoalha
  if (webgl.value && model.value?.hover(name, true)) return;
  if (rattling.value !== name) rattling.value = name;
}

function unhover(name: string) {
  if (hovered.value === name) hovered.value = null;
  model.value?.hover(name, false);
}

function openChest(name: string) {
  if (active.value) return;
  active.value = name;
  playChestRattleSound();
  playChestOpenSound();
  model3d.value = webgl.value && !!model.value?.open(name);
  // plano B: o recorte pintado chacoalha no lugar do 3D
  if (!model3d.value) rattling.value = name;
  // a luz sobe quando a tampa começa a abrir; a biblioteca abre com a tampa quase no alto
  later(CHEST_OPEN.lidFrom * 1000, () => {
    lit.value = true;
    void fx.value?.burst();
  });
  later(CHEST_OPEN.libraryAt * 1000, () => emit('open-library', name));
}

function closeChest() {
  lit.value = false;
  if (model3d.value) {
    model.value?.close();
    return;
  }
  playChestCloseSound();
  onClosed();
}

function onClosed() {
  model3d.value = false;
  active.value = null;
  rattling.value = null;
}

// a biblioteca fechou: a tampa desce
watch(
  () => props.libraryOpen,
  (open, was) => {
    if (!open && was && active.value) closeChest();
  },
);

onMounted(() => {
  // ?chestDebug=1: `__shopChest('iron', 0)` desenha o modelo parado por cima da pintura (para medir)
  if (new URLSearchParams(window.location.search).has('chestDebug')) {
    (window as unknown as Record<string, unknown>).__shopChest = (name: string, t = 0) =>
      model.value?.preview(name, t);
    (window as unknown as Record<string, unknown>).__shopChestHover = (name: string, on = true) =>
      on ? hover(name) : unhover(name);
  }
});

onBeforeUnmount(() => timers.forEach(clearTimeout));

defineExpose({ openChest, closeChest, active, lit, model3d, CHESTS });
</script>

<style scoped>
.shop-chests {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.plate,
.art {
  position: absolute;
  max-width: none;
  user-select: none;
  pointer-events: none;
}

/* parado, o recorte coincide com a pintura; só se mexe no chacoalho */
.art {
  opacity: 0;
}

.chest.is-rattling .art {
  opacity: 1;
  animation: chestRattle 0.5s ease-in-out;
}

/* abrindo sem WebGL: chacoalha mais */
.chest.is-open .art {
  opacity: 1;
  animation: chestRattle 0.42s ease-in-out;
}

/* o 3D ocupa o baú: o recorte parado cobre a placa até o modelo aparecer e cruza com ele (entrando e saindo) */
.chest.is-model .art {
  opacity: 1;
  animation: none;
  transition: opacity 0.12s linear;
}

.chest.is-model.is-shown .art {
  opacity: 0;
}

@keyframes chestRattle {
  0%,
  100% {
    transform: rotate(0) translateY(0);
  }
  15% {
    transform: rotate(-1.6deg) translateY(-1%);
  }
  32% {
    transform: rotate(1.3deg) translateY(0);
  }
  50% {
    transform: rotate(-0.9deg) translateY(-0.6%);
  }
  68% {
    transform: rotate(0.6deg) translateY(0);
  }
  84% {
    transform: rotate(-0.3deg);
  }
}

/* luz que escapa pela fresta da tampa: só com o mouse em cima, cintilando como ouro lá dentro */
.seam {
  position: absolute;
  border-radius: 50%;
  /* um fio claro na fresta e um halo mais largo e fraco em volta */
  background:
    radial-gradient(
      ellipse 46% 20% at 50% 50%,
      rgba(255, 248, 210, 1) 0%,
      rgba(255, 220, 130, 0.95) 55%,
      transparent 100%
    ),
    radial-gradient(
      ellipse 50% 50% at 50% 50%,
      rgba(255, 190, 80, 0.75) 0%,
      rgba(255, 150, 50, 0.35) 45%,
      transparent 80%
    );
  mix-blend-mode: screen;
  filter: blur(0.06cqw);
  opacity: 0;
  transform: scaleY(0.3);
  transition:
    opacity 0.25s ease-out,
    transform 0.25s ease-out;
}

.seam.is-lit {
  opacity: 1;
  transform: scaleY(1);
  /* acende quando a tampa do modelo já desgrudou */
  transition-delay: 0.22s;
  animation: seamFlicker 1.1s steps(1) 0.22s infinite;
}

@keyframes seamFlicker {
  0% {
    opacity: 0.85;
  }
  22% {
    opacity: 1;
  }
  41% {
    opacity: 0.7;
  }
  63% {
    opacity: 0.95;
  }
  81% {
    opacity: 0.78;
  }
}

.hit {
  position: absolute;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  pointer-events: auto;
}

.hit:focus-visible {
  outline: 2px dashed rgba(255, 220, 150, 0.7);
  outline-offset: 2px;
}
</style>
