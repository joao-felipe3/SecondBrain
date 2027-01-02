<!-- A folha que sobe do pé da tela: as ações e os formulários curtos da trilha no celular. -->
<template>
  <Teleport to="body">
    <div class="bottom-scrim" @click.self="$emit('close')">
      <section
        ref="sheet"
        class="bottom-sheet"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        tabindex="-1"
      >
        <h2>{{ title }}</h2>
        <slot />
        <!-- sem texto, quem usa a folha põe o próprio botão de cancelar -->
        <button v-if="closeText" type="button" class="bottom-close" @click="$emit('close')">
          {{ closeText }}
        </button>
      </section>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useBackButton } from '~/composables/ui/useBackButton';

withDefaults(defineProps<{ title: string; closeText?: string }>(), { closeText: 'Fechar' });
const emit = defineEmits<{ close: [] }>();

useBackButton(() => emit('close'));

const sheet = ref<HTMLElement | null>(null);
function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  if (document.querySelector('.v-overlay--active')) return;
  // com uma folha sobre a outra, só a de cima fecha
  if ([...document.querySelectorAll('.bottom-sheet')].at(-1) !== sheet.value) return;
  event.preventDefault();
  emit('close');
}

let before: Element | null = null;
onMounted(() => {
  before = document.activeElement;
  // o foco vai para a folha, e não para o campo: o teclado só sobe quando a pessoa toca nele
  sheet.value?.focus({ preventScroll: true });
  document.addEventListener('keydown', onKeydown);
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown);
  if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
});
</script>

<style src="./PhoneAcademyPaper.css"></style>
<style scoped>
.bottom-scrim {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  align-items: flex-end;
  background: rgb(18 8 3 / 64%);
}

.bottom-sheet {
  display: grid;
  gap: 10px;
  box-sizing: border-box;
  width: 100%;
  max-width: 720px;
  max-height: 92dvh;
  margin: 0 auto;
  padding: 15px 16px calc(10px + env(safe-area-inset-bottom, 0px));
  overflow-y: auto;
  border: 1.5px solid #c99748;
  border-bottom: 0;
  border-radius: 16px 16px 0 0;
  outline: 0;
  background:
    linear-gradient(#fff8e6c4, #f3e2bac4),
    url(/imagens/phone/cotton.webp) center / 256px;
  box-shadow:
    0 0 0 3px #3a1d0b,
    0 -10px 28px #000a;
  color: #3a2412;
  font-family: var(--font-guild-body);
  scrollbar-width: none;
}

.bottom-sheet h2 {
  margin: 0;
  color: #6b3a12;
  font: 400 1.24rem/1.1 var(--font-guild-title);
}

.bottom-close {
  min-height: 44px;
  color: #6d4c2c;
  font: 600 0.9rem var(--font-guild-body);
  text-align: center;
}
</style>
