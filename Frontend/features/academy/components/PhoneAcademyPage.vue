<!--
  Uma ferramenta da trilha aberta no celular: a folha acima da barra de baixo, com um pedaço do salão pintado no topo e,
  quando há, os botões presos no pé. Não é `aria-modal` porque isso esconderia a barra (phone.css). Esc e o botão voltar
  do aparelho fecham.
-->
<template>
  <div ref="leaf" class="academy-leaf" role="dialog" :aria-label="title">
    <header
      class="leaf-head"
      :style="{ '--art': `url(/imagens/phone/${art.includes('-') ? art : `academy-${art}`}.webp)` }"
    >
      <button ref="back" type="button" class="leaf-back" :aria-label="backLabel" @click="close">
        ‹
      </button>
      <div class="leaf-titles">
        <h2>{{ title }}</h2>
        <p>{{ sub }}</p>
      </div>
      <slot name="head" />
    </header>
    <div class="leaf-paper">
      <div v-if="$slots.top" class="leaf-top"><slot name="top" /></div>
      <div ref="scroller" class="leaf-scroll"><slot /></div>
      <footer v-if="$slots.foot" class="leaf-foot"><slot name="foot" /></footer>
    </div>
  </div>
</template>

<script lang="ts">
/** os recortes para o topo (scripts/phone-art.py): os do salão e, com o nome inteiro, os de outra sala */
export type LeafArt =
  | 'book'
  | 'map'
  | 'books'
  | 'sage'
  | 'scrolls'
  | 'quill'
  | 'window'
  | 'owl'
  | 'training-week'
  | 'training-plants'
  | 'training-fire'
  | 'training-cycle'
  | 'training-arms'
  | 'training-potions'
  | 'house-plan'
  | 'house-intake'
  | 'house-recipes'
  | 'house-review'
  | 'house-profile'
  | 'market-list'
  | 'market-pantry'
  | 'market-cook'
  | 'room-letters'
  | 'room-person'
  | 'room-care'
  | 'room-gifts'
  | 'room-dates'
  | 'room-journal';
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useBackButton } from '~/composables/ui/useBackButton';

withDefaults(defineProps<{ title: string; sub: string; art: LeafArt; backLabel?: string }>(), {
  backLabel: 'Voltar à trilha',
});
const emit = defineEmits<{ close: [] }>();
const close = () => emit('close');

const leaf = ref<HTMLElement | null>(null);
const back = ref<HTMLButtonElement | null>(null);
const scroller = ref<HTMLElement | null>(null);
defineExpose({
  scrollToTop: () => scroller.value?.scrollTo?.({ top: 0 }),
  scrollToEnd: () => scroller.value?.scrollTo?.({ top: scroller.value.scrollHeight }),
});

useBackButton(close);

function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  // uma janela por cima (folha de baixo, confirmação, sala de prática) trata o Esc dela
  if (document.querySelector("[aria-modal='true'], .v-overlay--active")) return;
  // com duas páginas abertas (os ajustes sobre uma ferramenta), só a de cima fecha
  if ([...document.querySelectorAll('.academy-leaf')].at(-1) !== leaf.value) return;
  event.preventDefault();
  close();
}

let before: Element | null = null;
onMounted(() => {
  before = document.activeElement;
  back.value?.focus({ preventScroll: true });
  document.addEventListener('keydown', onKeydown);
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown);
  if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
});
</script>

<style src="./PhoneAcademyPaper.css"></style>
<style scoped>
.academy-leaf {
  position: fixed;
  inset: 0 0 var(--phone-bar, 0px);
  z-index: 40;
  display: flex;
  flex-direction: column;
  background: #24160e;
  font-family: var(--font-guild-body);
}

.leaf-head {
  display: grid;
  flex: none;
  grid-template-columns: 44px minmax(0, 1fr);
  grid-template-rows: 1fr auto;
  align-items: center;
  gap: 0 10px;
  min-height: 105px;
  padding-top: env(safe-area-inset-top, 0px);
  background:
    linear-gradient(90deg, #1a0a04f2 26%, #1a0a0480 58%, #1a0a0400 82%),
    linear-gradient(transparent 60%, #1a0a0499),
    var(--art) 50% 0 / cover #2a130a;
  color: #ffe9bd;
}

/* a viga com os pregos de latão */
.leaf-head::after {
  content: '';
  grid-column: 1 / -1;
  height: 13px;
  border-top: 1.5px solid #c99748;
  border-bottom: 2px solid #120804;
  background:
    radial-gradient(circle, #ffe7ad 0, #9a6a24 2.4px, #4a2c0c 3.4px, transparent 4px) 0 50% / 16.66% 100%,
    linear-gradient(#5c371d, #221108);
}

.leaf-back {
  width: 42px;
  height: 42px;
  margin-left: 10px;
  border: 1.5px solid #c99748;
  border-radius: 50%;
  background: #2c170ae0;
  box-shadow: 0 3px 6px #000a;
  color: #ffe9bd;
  font-size: 1.6rem;
  line-height: 1;
}

.leaf-back:focus-visible {
  outline: 3px solid #ffd98a;
  outline-offset: 1px;
}

.leaf-titles {
  min-width: 0;
  padding: 0 14px 0 8px;
}

.leaf-titles h2 {
  display: -webkit-box;
  max-width: 76%;
  margin: 0;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  font: 400 1.34rem/1.15 var(--font-guild-title);
  overflow-wrap: anywhere;
  text-shadow: 0 2px 4px #000;
}

.leaf-titles p {
  max-width: 66%;
  margin: 0;
  overflow: hidden;
  color: #e8cfa4;
  font-size: 0.78rem;
  text-overflow: ellipsis;
  text-shadow: 0 1px 3px #000;
  white-space: nowrap;
}

/* a folha de papel: o conteúdo rola dentro dela e o pé fica parado */
.leaf-paper {
  display: flex;
  flex: 1;
  flex-direction: column;
  box-sizing: border-box;
  width: calc(100% - 20px);
  max-width: 720px;
  min-height: 0;
  margin: 0 auto;
  overflow: hidden;
  border-radius: 4px 10px 0 0;
  background:
    linear-gradient(#fff8e6b8, #f3e2bab8),
    url(/imagens/phone/cotton.webp) center / 256px;
  box-shadow: inset 14px 0 18px -14px #6b431d;
  color: #3a2412;
}

.leaf-scroll {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 11px;
  min-height: 0;
  padding: 12px 14px 24px;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
}

.leaf-scroll::-webkit-scrollbar {
  display: none;
}

.leaf-top {
  flex: none;
  padding: 12px 14px 0;
}

/* o que passa por baixo do pé some aos poucos */
.leaf-scroll:has(+ .leaf-foot) {
  padding-bottom: 14px;
  mask-image: linear-gradient(#000 calc(100% - 14px), transparent);
}

.leaf-top + .leaf-scroll {
  mask-image: linear-gradient(transparent, #000 12px calc(100% - 14px), transparent);
}

.leaf-foot {
  display: grid;
  flex: none;
  gap: 9px;
  padding: 2px 14px 24px;
}

@media (max-height: 780px) {
  .leaf-head {
    min-height: 81px;
  }

  .leaf-titles h2 {
    -webkit-line-clamp: 1;
    line-clamp: 1;
  }

  .leaf-scroll {
    gap: 9px;
  }

  .leaf-foot {
    padding-bottom: 21px;
  }
}

@media (max-height: 500px) {
  .leaf-head {
    min-height: 62px;
  }
}
</style>
