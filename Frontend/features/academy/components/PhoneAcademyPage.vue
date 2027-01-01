<!--
  Uma ferramenta da trilha aberta no celular: a página acima da barra de baixo, com o livro do púlpito no topo. Não é
  `aria-modal` porque isso esconderia a barra (phone.css). Esc e o botão voltar do aparelho fecham.
-->
<template>
  <div class="academy-leaf" role="dialog" :aria-label="title">
    <header class="leaf-head">
      <button ref="back" type="button" class="leaf-back" aria-label="Voltar à trilha" @click="close">
        ‹
      </button>
      <div class="leaf-titles">
        <h2>{{ title }}</h2>
        <p>{{ sub }}</p>
      </div>
    </header>
    <div ref="scroller" class="leaf-scroll"><slot /></div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useBackButton } from '~/composables/ui/useBackButton';

defineProps<{ title: string; sub: string }>();
const emit = defineEmits<{ close: [] }>();
const close = () => emit('close');

const back = ref<HTMLButtonElement | null>(null);
const scroller = ref<HTMLElement | null>(null);
defineExpose({ scrollToTop: () => scroller.value?.scrollTo?.({ top: 0 }) });

useBackButton(close);

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && !event.defaultPrevented) close();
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
    linear-gradient(90deg, #1a0a04f2 30%, #1a0a0466 70%, #1a0a0411),
    linear-gradient(transparent 60%, #1a0a04aa),
    url(/imagens/phone/academy-book.webp) 50% / cover #2a130a;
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
  margin: 0;
  font: 400 1.34rem/1.15 var(--font-guild-title);
  text-shadow: 0 2px 4px #000;
}

.leaf-titles p {
  max-width: 62%;
  margin: 0;
  overflow: hidden;
  color: #e8cfa4;
  font-size: 0.78rem;
  text-overflow: ellipsis;
  text-shadow: 0 1px 3px #000;
  white-space: nowrap;
}

.leaf-scroll {
  flex: 1;
  min-height: 0;
  padding: 0 10px;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
}

.leaf-scroll::-webkit-scrollbar {
  display: none;
}

@media (max-height: 780px) {
  .leaf-head {
    min-height: 81px;
  }
}

@media (max-height: 500px) {
  .leaf-head {
    min-height: 62px;
  }
}
</style>
