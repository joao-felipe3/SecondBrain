<!--
  Folha de tela cheia no celular (contrato aberto, livro do projeto, ficha): cobre a barra de baixo, tem voltar e título
  em cima e, quando há, os botões presos embaixo. Esc e o botão voltar do aparelho fecham.
-->
<template>
  <Teleport to="body">
    <div class="phone-sheet" :class="`is-${tone}`" role="dialog" aria-modal="true" :aria-label="title">
      <header class="sheet-head">
        <button ref="back" type="button" class="sheet-back" aria-label="Voltar" @click="emit('close')">
          ‹
        </button>
        <h2 class="sheet-title">{{ title }}</h2>
        <div class="sheet-side"><slot name="side" /></div>
      </header>
      <slot name="top" />
      <div ref="scroller" class="sheet-body"><slot /></div>
      <footer v-if="$slots.footer" class="sheet-foot"><slot name="footer" /></footer>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useBackButton } from '~/composables/ui/useBackButton';

withDefaults(defineProps<{ title: string; tone?: 'paper' | 'wood' }>(), { tone: 'paper' });
const emit = defineEmits<{ close: [] }>();

const back = ref<HTMLButtonElement | null>(null);
const scroller = ref<HTMLElement | null>(null);
defineExpose({ scrollToTop: () => scroller.value?.scrollTo({ top: 0 }) });

useBackButton(() => emit('close'));

function onKeydown(event: KeyboardEvent) {
  // uma janela aberta por cima (confirmação, calendário) trata o Esc antes
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  if (document.querySelector('.v-overlay--active')) return;
  emit('close');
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

<style scoped>
.phone-sheet {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  flex-direction: column;
  padding-top: env(safe-area-inset-top, 0px);
  font-family: var(--font-guild-body);
}

.phone-sheet.is-paper {
  background: linear-gradient(#f7e9c9, #ecd6a8);
  color: #2d1a0c;
}

.phone-sheet.is-wood {
  background: #24160e;
  color: #f3e6cc;
}

.sheet-head {
  flex: none;
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr) minmax(48px, auto);
  align-items: center;
  min-height: 56px;
  padding: 4px 10px;
  border-bottom: 1px solid rgba(146, 104, 54, 0.35);
}

.is-wood .sheet-head {
  border-bottom-color: rgba(196, 148, 80, 0.28);
}

.sheet-back {
  width: 48px;
  height: 48px;
  border-radius: 10px;
  font-size: 2rem;
  line-height: 1;
  transition: background-color 0.12s ease;
}

.sheet-back:active {
  background: rgba(146, 104, 54, 0.18);
}

.is-wood .sheet-back:active {
  background: rgba(255, 224, 172, 0.12);
}

.sheet-back:focus-visible {
  outline: 2px solid #b0451f;
  outline-offset: -4px;
  border-radius: 10px;
}

.sheet-title {
  overflow: hidden;
  font: 400 1.38rem/1.15 var(--font-guild-title);
  letter-spacing: 0.02em;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sheet-side {
  display: flex;
  justify-content: flex-end;
}

.sheet-body {
  flex: 1;
  box-sizing: border-box;
  width: 100%;
  max-width: 720px;
  min-height: 0;
  margin: 0 auto;
  padding: 0 16px 20px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.sheet-foot {
  flex: none;
  padding: 10px 16px calc(12px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid #c2a06c;
}

.is-wood .sheet-foot {
  border-top: 2px solid #6d4a30;
  background: #2b1a10;
}
</style>
