<template>
  <!-- A cartógrafa na trilha (ADR-053): de vez em quando, num trecho de colheita, ela desenha o lugar ou colhe uma
       erva por perto. Chega e vai embora andando pela beira da cena. Fica presa ao chão, como as ervas, e não pede nem conta nada. -->
  <Transition name="partner-trail">
    <div v-if="manifest && here" class="partner-trail" aria-hidden="true" :style="layerStyle">
      <div class="pixel-fighter is-partner" :class="walking && `is-${walking}`" :style="spotStyle">
        <span class="pixel-shadow" />
        <ActionSpritePlayer
          :manifest="manifest"
          :action="walking ? 'walk' : busy ? task : 'idle'"
          :flip="walking === 'leaving'"
          :zoom="zoom"
          :size="64"
          fallback-mode="emoji"
          fallback-emoji=""
          force-motion
        />
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { usePartnerCharacter } from '~/features/adventure/composables/usePartnerCharacter';
import ActionSpritePlayer from '~/features/hero/components/ActionSpritePlayer.vue';

/** adiante na trilha, fora do caminho do herói e das ervas: o meio e a linha dos pés, em px da cena */
const SPOT = [362, 186] as const;
/** chega depois que o foco já engrenou, fica um pouco e deixa a trilha vazia por bem mais tempo */
const FIRST_MS = 20_000;
const STAY_MS = 45_000;
const AWAY_MS = 180_000;
const REST_MS = 3_500;
/** a folha de colher toca uma vez e termina de pé; a de desenhar se repete */
const TASK_MS = { draw: 9_000, gather: 2_200 };
/** de fora da cena até o lugar, mesmo com o chão todo andado, na velocidade em que o pé apoiado não escorrega */
const WAY = 216;
const WALK_MS = (WAY / 28) * 1000;

const props = defineProps<{
  /** px de tela por px da cena */
  zoom: number;
  /** o quanto o chão andou para trás, em px da cena, e em quanto tempo */
  shift: number;
  shiftMs: number;
}>();

const { manifest, load } = usePartnerCharacter();
const tasks = computed(() =>
  (['draw', 'gather'] as const).filter((pose) => manifest.value?.actions[pose]),
);
const visit = ref(0);
const here = ref(false);
const busy = ref(false);
const walking = ref<'coming' | 'leaving' | null>(null);
const task = computed(() => tasks.value[visit.value % tasks.value.length]!);

const layerStyle = computed(() => ({
  '--shift': `${-props.shift * props.zoom}px`,
  '--shift-ms': `${props.shiftMs}ms`,
}));
const spotStyle = computed(() => ({
  left: `${SPOT[0] * props.zoom}px`,
  top: `${SPOT[1] * props.zoom}px`,
  '--way': `${WAY * props.zoom}px`,
  '--walk-ms': `${WALK_MS}ms`,
}));

let coming: ReturnType<typeof setTimeout> | undefined;
let working: ReturnType<typeof setTimeout> | undefined;
function work() {
  working = setTimeout(
    () => {
      busy.value = !busy.value;
      work();
    },
    busy.value ? TASK_MS[task.value] : REST_MS,
  );
}
function come(ms: number) {
  coming = setTimeout(() => {
    here.value = true;
    walk('coming', () => {
      work();
      coming = setTimeout(() => {
        clearTimeout(working);
        busy.value = false;
        walk('leaving', () => {
          here.value = false;
          come(AWAY_MS);
          visit.value++;
        });
      }, STAY_MS);
    });
  }, ms);
}
/** um arquivo sem a caminhada pula esta parte: aparece e some aos poucos */
function walk(way: 'coming' | 'leaving', then: () => void) {
  if (!manifest.value?.actions.walk) return then();
  walking.value = way;
  coming = setTimeout(() => {
    walking.value = null;
    then();
  }, WALK_MS);
}
let gone = false;
onMounted(async () => {
  await load();
  // um arquivo antigo, sem as poses da trilha, continua valendo só no acampamento
  if (!gone && tasks.value.length) come(FIRST_MS);
});
onBeforeUnmount(() => {
  gone = true;
  clearTimeout(coming);
  clearTimeout(working);
});
</script>

<style scoped src="../../hero/components/pixelArena.css"></style>
<style scoped>
.partner-trail {
  position: absolute;
  inset: 0;
  pointer-events: none;
  transform: translateX(var(--shift));
  transition:
    transform var(--shift-ms) linear,
    opacity 1.6s ease;
}
.partner-trail-enter-from,
.partner-trail-leave-to {
  opacity: 0;
}
.pixel-fighter.is-partner {
  z-index: 1;
}
.is-coming {
  animation: partner-walk var(--walk-ms) linear backwards;
}
.is-leaving {
  animation: partner-walk var(--walk-ms) linear reverse forwards;
}
@keyframes partner-walk {
  from {
    translate: var(--way) 0;
  }
  to {
    translate: 0 0;
  }
}
.pixel-fighter.is-partner .pixel-shadow {
  width: calc(var(--z) * 34);
  height: calc(var(--z) * 8);
}
</style>
