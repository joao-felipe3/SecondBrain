<template>
  <!-- Mapa de Destinos: o caminho tomado aceso, os outros em silhueta com uma pista.
       Os selos da Floresta saem de
       `destiny_seals.py`; os das outras regiões são um arquivo por marca, do `region_art.py`. -->
  <section class="destiny-frame" aria-labelledby="destiny-title">
    <header class="destiny-head">
      <h3 id="destiny-title">{{ ending }}</h3>
      <p v-for="bond in bondList" :key="bond.name" class="destiny-bond">
        <span class="bond-icon" :style="{ '--i': bond.level }" aria-hidden="true" />
        Laço com {{ bond.name }}: {{ BOND_NAMES[bond.level] }}
      </p>
    </header>
    <ol class="destiny-steps">
      <li v-for="step in steps" :key="step.title" class="destiny-step" :class="{ 'is-lit': step.lit }">
        <h4>{{ step.title }}</h4>
        <p v-if="step.note" class="destiny-note">{{ step.note }}</p>
        <ul>
          <li
            v-for="path in step.paths"
            :key="path.mark"
            class="destiny-path"
            :class="{ 'is-taken': path.taken }"
          >
            <span
              class="destiny-seal"
              :class="{ 'is-file': path.column < 0 }"
              :style="
                path.column < 0
                  ? { backgroundImage: `url(/sprites/regions/selos/${path.mark}.webp)` }
                  : { '--i': path.column }
              "
              aria-hidden="true"
            />
            <span v-if="path.text" class="destiny-text">{{ path.text }}</span>
            <span v-else class="destiny-hidden">Caminho não tomado</span>
          </li>
        </ul>
      </li>
    </ol>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  BOND_NAMES,
  FOREST_DESTINY,
  SEAL_ORDER,
  type DestinyRun,
  type DestinyStep,
} from '~/features/hero/composables/destinyMap';

/** sem `steps`, é a Floresta */
const props = defineProps<{
  run: DestinyRun;
  steps?: DestinyStep[];
  title?: string;
  bonds?: { name: string; level: number }[];
}>();

const has = (mark: string) => (props.run.marks as string[]).includes(mark);
const ending = computed(() =>
  props.steps ? (props.title ?? 'Destinos') : has('nara') ? 'Duas cadeiras' : 'Uma cadeira vazia',
);
const bondList = computed(
  () =>
    props.bonds ?? [
      { name: 'Bram', level: props.run.bonds.bram },
      ...(props.run.bonds.nara === undefined ? [] : [{ name: 'Nara', level: props.run.bonds.nara }]),
    ],
);
const steps = computed(() =>
  (props.steps ?? FOREST_DESTINY).map(({ title, paths, unmarked }) => {
    const marked = paths.some((path) => has(path.mark));
    return {
      title,
      lit: marked || !!unmarked,
      note: marked ? undefined : unmarked,
      paths: paths.map((path) => {
        const taken = has(path.mark);
        const hint = path.hintNeedsRival && !marked ? undefined : path.hint;
        return {
          mark: path.mark,
          column: (SEAL_ORDER as readonly string[]).indexOf(path.mark),
          taken,
          text: taken ? path.label : hint,
        };
      }),
    };
  }),
);
</script>

<style scoped>
.destiny-frame {
  container-type: inline-size;
  padding: 16px;
  color: #efe6d8;
  background: #1f1a22;
  border: 2px solid #5c301e;
}
.destiny-head {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 24px;
  align-items: center;
  margin-bottom: 16px;
}
.destiny-head h3 {
  margin: 0;
  font-size: 1.25rem;
}
.destiny-bond {
  display: flex;
  gap: 8px;
  align-items: center;
  margin: 0;
}
.bond-icon {
  width: 48px;
  height: 48px;
  background: url('/sprites/map/lacos.webp') calc(var(--i) * -48px) 0;
  image-rendering: pixelated;
}
.destiny-steps,
.destiny-step ul {
  padding: 0;
  margin: 0;
  list-style: none;
}
/* a trilha que liga as decisões: no celular desce pela esquerda, na tela larga corre por cima */
.destiny-step {
  position: relative;
  padding: 0 0 20px 24px;
}
.destiny-step::before {
  position: absolute;
  top: 10px;
  bottom: -10px;
  left: 5px;
  width: 3px;
  content: '';
  background: repeating-linear-gradient(#ffd66e 0 6px, transparent 6px 12px);
}
.destiny-step:last-child::before {
  display: none;
}
.destiny-step::after {
  position: absolute;
  top: 4px;
  left: 0;
  width: 13px;
  height: 13px;
  content: '';
  background: #1f1a22;
  border: 3px solid #7a6c80;
}
.destiny-step.is-lit::after {
  background: #ffd66e;
  border-color: #5c301e;
}
.destiny-step h4 {
  margin: 0 0 8px;
  font-size: 1rem;
}
.destiny-note {
  margin: 0 0 8px;
  color: #ffd66e;
}
.destiny-path {
  --z: 1px;
  display: flex;
  gap: 12px;
  align-items: center;
  margin-bottom: 8px;
  color: #b9adbe;
}
.destiny-path.is-taken {
  color: #ffd66e;
}
.destiny-seal {
  flex: none;
  width: calc(var(--z) * 60);
  height: calc(var(--z) * 60);
  background: url('/sprites/map/selos.webp') calc(var(--z) * var(--i) * -60) calc(var(--z) * -60) /
    calc(var(--z) * 840) calc(var(--z) * 120);
  image-rendering: pixelated;
}
.is-taken .destiny-seal {
  background-position-y: 0;
}
.destiny-seal.is-file {
  background-position: center;
  background-repeat: no-repeat;
  background-size: contain;
  filter: brightness(0.35) grayscale(1);
}
.is-taken .destiny-seal.is-file {
  filter: none;
}
.destiny-text {
  font-size: 0.875rem;
  line-height: 1.35;
}
.destiny-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
@container (min-width: 960px) {
  .destiny-steps {
    display: grid;
    grid-auto-columns: 1fr;
    grid-auto-flow: column;
  }
  .destiny-step {
    padding: 28px 8px 0;
    text-align: center;
  }
  .destiny-step::before {
    top: 5px;
    bottom: auto;
    left: 50%;
    width: 100%;
    height: 3px;
    background: repeating-linear-gradient(90deg, #ffd66e 0 6px, transparent 6px 12px);
  }
  .destiny-step::after {
    top: 0;
    left: calc(50% - 6px);
  }
  .destiny-path {
    --z: 2px;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 16px;
  }
}
</style>
