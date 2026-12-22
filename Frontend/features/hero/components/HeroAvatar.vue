<template>
  <div
    class="hero-avatar"
    :class="[`crop-${crop}`, `mood-${mood}`, { 'is-leveling': levelUp }]"
    role="img"
    :aria-label="label"
  >
    <div class="hero-stage" :style="stageStyle">
      <TransitionGroup name="hero-layer">
        <img
          v-for="layer in layers"
          :key="layer.key"
          class="hero-layer"
          :src="layer.src"
          :style="layerStyle(layer.box)"
          alt=""
          draggable="false"
          decoding="async"
        />
      </TransitionGroup>
      <!-- corpo vivo (protótipo): o boneco animado cobre a pintura quando fica pronto; sem WebGL, fica a pintura -->
      <GuildPuppetCanvas
        v-if="puppetSrc"
        :key="puppetKey"
        ref="puppet"
        class="hero-puppet"
        :src="puppetSrc"
        :params="puppetParams"
        :prepare="prepare"
        standalone
      />
    </div>

    <!-- humor do check-in (#3): só luz e cor, a pintura é a mesma -->
    <span v-if="mood === 'produtivo'" class="hero-aura" aria-hidden="true"></span>
    <span v-else-if="mood === 'distracao'" class="hero-dim" aria-hidden="true"></span>

    <!-- level up: clarão e faíscas subindo -->
    <span
      v-if="levelUp"
      class="hero-levelup"
      aria-hidden="true"
      @animationend.self="emit('levelUpDone')"
    >
      <span v-for="n in 10" :key="n" class="hero-spark" :style="sparkStyle(n)"></span>
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import GuildPuppetCanvas from '~/features/hall/components/GuildPuppetCanvas.vue';
import type { Puppet, PuppetParams } from '~/features/hall/composables/puppet';
import { equipmentSignature, prepareHeroPuppet } from '~/features/hero/composables/heroPuppet';
import { woundedParams } from '~/features/hero/composables/heroActor';
import { WOUND_LABELS, type HeroWound } from '~/composables/utils/character';
import { useHeroActorStore } from '~/stores/heroActor';
import {
  layerStyle,
  layersFor,
  portraitStageStyle,
  tierForLevel,
  woundLayers,
  type HeroEquipped,
  type HeroMood,
} from '~/features/hero/composables/useHeroAvatar';

const props = withDefaults(
  defineProps<{
    level: number;
    equipped?: HeroEquipped;
    mood?: HeroMood;
    /** 'full' = corpo inteiro no nicho; 'portrait' = rosto preenchendo um quadro quadrado */
    crop?: 'full' | 'portrait';
    levelUp?: boolean;
    /** ferimento pela Vida baixa: curativos no rosto e, ferido, expressão abatida */
    wound?: HeroWound;
    /** Energia baixa: rosto abatido na pintura e postura caída no boneco */
    tired?: boolean;
    /**
     * Corpo vivo: parâmetros do boneco animado (`massa`, `cansaco`, `animo`, `foco`). Por enquanto só existe o boneco
     * do aprendiz; os itens equipados vão presos aos ossos dele (`prepareHeroPuppet`) e acompanham o corpo.
     */
    live?: PuppetParams | null;
  }>(),
  {
    equipped: () => ({}),
    mood: 'neutro',
    crop: 'full',
    levelUp: false,
    wound: 'none',
    tired: false,
    live: null,
  },
);

const emit = defineEmits<{ (e: 'levelUpDone'): void }>();

const layers = computed(() => [
  ...layersFor(props.level, props.equipped),
  ...woundLayers(props.wound, props.tired, props.level),
]);
const puppetParams = computed(() =>
  props.live ? woundedParams(props.live, props.wound, props.tired) : undefined,
);
const stageStyle = computed(() => (props.crop === 'portrait' ? portraitStageStyle() : {}));
const label = computed(() => {
  const signs = [WOUND_LABELS[props.wound].toLowerCase(), props.tired && 'cansado'].filter(Boolean);
  return [`Herói ${tierForLevel(props.level).name}`, `nível ${props.level}`, ...signs].join(', ');
});

/** tiers com boneco animado (protótipo: só o aprendiz) */
const PUPPET_TIERS = new Set(['aprendiz']);
const puppetSrc = computed(() => {
  if (!props.live || props.crop !== 'full') return null;
  const tier = tierForLevel(props.level).id;
  if (!PUPPET_TIERS.has(tier)) return null;
  return `/imagens/hero/puppet/${tier}/puppet.json`;
});

/** O boneco é montado uma vez por carga: trocar o equipamento (ou o nível, ou o ferimento) remonta com a chave nova. */
const puppetKey = computed(
  () => `${tierForLevel(props.level).id}|${equipmentSignature(props.equipped)}|${props.wound}`,
);
const prepare = (p: Puppet) =>
  prepareHeroPuppet(p, { level: props.level, equipped: props.equipped, wound: props.wound });

const puppet = ref<InstanceType<typeof GuildPuppetCanvas> | null>(null);
/** toca um gesto do boneco (`bocejo`, `animado`); sem boneco não faz nada */
function play(gesture: string) {
  puppet.value?.play(gesture);
}
defineExpose({ play, hasPuppet: computed(() => !!puppetSrc.value) });

// o ator manda: uma reação nova (tarefa feita, nível novo...) vira o gesto do boneco
const actor = useHeroActorStore();
watch(
  () => actor.lastReaction?.seq,
  () => {
    const gesture = actor.lastReaction?.gesture;
    if (gesture) play(gesture);
  },
);

/** faíscas espalhadas de forma fixa (sem aleatório: o SSR e o cliente desenham igual) */
function sparkStyle(n: number): Record<string, string> {
  const x = 18 + ((n * 37) % 64);
  return {
    left: `${x}%`,
    animationDelay: `${(n % 5) * 0.09}s`,
    '--drift': `${((n * 53) % 21) - 10}px`,
  };
}
</script>

<style scoped>
.hero-avatar {
  position: relative;
  overflow: hidden;
  isolation: isolate;
  background: hsl(25, 25%, 18%);
}

.crop-full {
  aspect-ratio: 2 / 3;
}

.crop-portrait {
  aspect-ratio: 1;
}

.hero-stage {
  position: absolute;
  inset: 0;
  aspect-ratio: 2 / 3;
  transition: filter 0.6s ease;
}

.crop-portrait .hero-stage {
  inset: auto;
}

.hero-layer {
  position: absolute;
  display: block;
  max-width: none;
  user-select: none;
  pointer-events: none;
}

/* troca de tier ou de item: dissolve, como os quadros do Hall Life */
.hero-layer-enter-active,
.hero-layer-leave-active {
  transition: opacity 0.22s ease;
}
.hero-layer-enter-from,
.hero-layer-leave-to {
  opacity: 0;
}

/* ===== humor ===== */
.hero-aura {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(
    ellipse 55% 48% at 50% 52%,
    hsla(43, 100%, 62%, 0.34) 0%,
    hsla(38, 100%, 50%, 0.12) 55%,
    transparent 80%
  );
  mix-blend-mode: screen;
  animation: heroAura 3.2s ease-in-out infinite;
}

.crop-portrait .hero-aura {
  background: radial-gradient(circle at 50% 55%, hsla(43, 100%, 62%, 0.3) 0%, transparent 70%);
}

.mood-distracao .hero-stage {
  filter: saturate(0.55) brightness(0.82);
}

.hero-dim {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse at 50% 45%, transparent 35%, hsla(225, 35%, 12%, 0.5) 100%);
}

@keyframes heroAura {
  0%,
  100% {
    opacity: 0.65;
  }
  50% {
    opacity: 1;
  }
}

/* ===== level up ===== */
.hero-levelup {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse at 50% 55%, hsla(45, 100%, 75%, 0.75) 0%, transparent 65%);
  mix-blend-mode: screen;
  animation: heroFlash 1.4s ease-out forwards;
}

.hero-spark {
  position: absolute;
  bottom: 8%;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: hsl(45, 100%, 72%);
  box-shadow: 0 0 6px 2px hsla(40, 100%, 55%, 0.8);
  opacity: 0;
  animation: heroSpark 1.1s ease-out forwards;
}

@keyframes heroFlash {
  0% {
    opacity: 0;
  }
  18% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}

@keyframes heroSpark {
  0% {
    opacity: 0;
    transform: translate(0, 0) scale(0.6);
  }
  15% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(var(--drift, 0), -12rem) scale(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .hero-stage,
  .hero-layer-enter-active,
  .hero-layer-leave-active {
    transition: none;
  }
  .hero-aura {
    animation: none;
    opacity: 0.85;
  }
  .hero-spark {
    display: none;
  }
  .hero-levelup {
    animation-duration: 0.01s;
  }
}
</style>
