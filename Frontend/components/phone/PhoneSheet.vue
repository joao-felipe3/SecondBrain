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
defineExpose({ scrollToTop: () => scroller.value?.scrollTo?.({ top: 0 }) });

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
  position: fixed;
  background:
    radial-gradient(ellipse at 50% 0%, rgba(255, 244, 214, 0.48), transparent 52%),
    radial-gradient(ellipse at 50% 100%, rgba(124, 78, 30, 0.24), transparent 54%),
    linear-gradient(180deg, #ead8b2 0%, #d9c192 100%);
  color: #2d1a0c;
}

.phone-sheet.is-paper::before {
  content: '';
  position: fixed;
  inset: 0;
  z-index: 0;
  opacity: 0.045;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  mix-blend-mode: multiply;
  pointer-events: none;
}

.phone-sheet > * {
  position: relative;
  z-index: 1;
}

.phone-sheet.is-wood {
  background:
    linear-gradient(180deg, rgba(34, 16, 7, 0.62) 0%, rgba(18, 8, 3, 0.78) 100%),
    url(/imagens/phone/plank.webp) 0 0 / 320px auto;
  color: #f3e6cc;
}

.sheet-head {
  flex: none;
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr) minmax(48px, auto);
  align-items: center;
  min-height: 56px;
  padding: 6px 10px;
  border-bottom: 1.5px solid rgba(154, 110, 56, 0.48);
  background: linear-gradient(180deg, rgba(255, 246, 224, 0.34), transparent);
}

.is-wood .sheet-head {
  border-bottom-color: rgba(212, 166, 86, 0.45);
  background: linear-gradient(180deg, rgba(64, 35, 16, 0.5), rgba(26, 13, 6, 0.55));
}

.sheet-back {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  margin-left: 4px;
  border: 1px solid rgba(146, 102, 50, 0.48);
  border-radius: 50%;
  background: rgba(128, 86, 36, 0.12);
  box-shadow: inset 0 1px 0 rgba(255, 248, 232, 0.55);
  font-size: 1.7rem;
  line-height: 1;
  transition: background-color 0.12s ease;
}

.is-wood .sheet-back {
  border-color: rgba(212, 166, 86, 0.52);
  background: rgba(26, 13, 6, 0.6);
  color: #f8e2ac;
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
  border-top: 1.5px solid #c99748;
  background:
    linear-gradient(180deg, rgba(255, 224, 168, 0.12) 0%, transparent 28%),
    linear-gradient(180deg, rgba(44, 21, 9, 0.62) 0%, rgba(22, 10, 4, 0.84) 100%),
    url(/imagens/phone/plank.webp) center / 340px auto;
  box-shadow: 0 -6px 16px rgba(16, 7, 2, 0.28);
}

.is-wood .sheet-foot {
  border-top: 1.5px solid #c99748;
}

.sheet-foot :deep(.ph-btn.is-outline) {
  border-color: rgba(212, 166, 86, 0.62);
  background: rgba(255, 232, 186, 0.1);
  color: #f8e5ba;
}
</style>
