<!--
  Ficha do Aventureiro: quem é o herói à esquerda (`HeroSheetCard`) e cinco abas à direita (`HeroSheetTabs`). O tamanho é
  fixo: trocar de aba não faz a ficha pular, e o que não cabe vira página em vez de rolagem. No celular, a ficha é a tela
  inteira e rola.
-->
<template>
  <Teleport to="body">
    <Transition name="hero-sheet">
      <div v-if="player.isSheetOpen" class="hero-sheet-overlay" @click.self="player.closeSheet()">
        <div
          class="hero-sheet"
          :class="{ 'is-simple': !gameOn }"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hero-sheet-title"
        >
          <button
            type="button"
            class="settings-btn"
            title="Configurações: avisos, foco, planejamento e jogo"
            aria-label="Abrir as configurações"
            @click="openSettings()"
          >
            ⚙️
          </button>
          <button
            ref="closeBtn"
            type="button"
            class="close-seal-btn"
            title="Fechar a ficha"
            aria-label="Fechar a ficha"
            @click="player.closeSheet()"
          >
            <UiWaxSeal color="red" size="sm" icon="✕" interactive />
          </button>

          <HeroSheetCard v-if="gameOn" @vital="showVital" />
          <!-- modo simples (Fase 17B, item 21): com o jogo desligado, fica só o que é da pessoa -->
          <h2 v-else id="hero-sheet-title" class="simple-title">Como estou</h2>

          <HeroSheetTabs v-model:vital="vital" @open-loot="lootOpen = true" />
        </div>
      </div>
    </Transition>
    <!-- por cima da ficha: o diálogo do Vuetify nasce com z-index menor que o dela -->
    <LootLibrary v-model="lootOpen" :z-index="10050" />
  </Teleport>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import UiWaxSeal from '~/components/ui/diegetic/UiWaxSeal.vue';
import HeroSheetCard from '~/features/hero/components/HeroSheetCard.vue';
import HeroSheetTabs from '~/features/hero/components/HeroSheetTabs.vue';
import LootLibrary from '~/features/loot/components/LootLibrary.vue';
import { openSettings, useSettingsDialog } from '~/composables/ui/useSettingsDialog';
import { isTypingTarget } from '~/composables/ui/useSearchPalette';
import { scheduleCharacterRefresh } from '~/composables/useCharacter';
import { useGameOn } from '~/composables/useGameSwitch';
import { isWhyOpen } from '~/composables/useSuggestions';
import type { VitalId } from '~/composables/utils/vitals';
import { usePlayerStore } from '~/stores/player';
import { useWellbeingStore } from '~/stores/wellbeing';

const player = usePlayerStore();
const wellbeing = useWellbeingStore();
const gameOn = useGameOn();
/** As configurações abrem por cima da ficha, que continua aberta por baixo. */
const { active: settingsActive } = useSettingsDialog();

const closeBtn = ref<HTMLButtonElement | null>(null);
const lootOpen = ref(false);
/** O vital aberto na aba Vitais; sem escolha, a aba mostra o que mais precisa de atenção. */
const vital = ref<VitalId | null>(null);

function showVital(id: VitalId) {
  vital.value = id;
  player.openSheet('vitais');
}

function onKeydown(event: KeyboardEvent) {
  // a biblioteca de loot aberta por cima tem o seu próprio Esc
  if (event.key === 'Escape' && !lootOpen.value && !settingsActive.value && !isWhyOpen())
    player.closeSheet();
}

/** Tecla C: abre e fecha a ficha de qualquer sala (fora de campos de texto e sem modificadores). */
function onGlobalKey(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.repeat) return;
  if (event.key.toLowerCase() !== 'c' || event.ctrlKey || event.metaKey || event.altKey) return;
  if (isTypingTarget(event.target) || settingsActive.value || isWhyOpen()) return;
  event.preventDefault();
  if (player.isSheetOpen) player.closeSheet();
  else player.openSheet();
}
onMounted(() => document.addEventListener('keydown', onGlobalKey));
onBeforeUnmount(() => document.removeEventListener('keydown', onGlobalKey));

watch(
  () => player.isSheetOpen,
  async (open) => {
    if (typeof document === 'undefined') return;
    if (open) {
      vital.value = null;
      // o que a ficha mostra do jogo (vida, missões, limite do check-in) chega fresco
      scheduleCharacterRefresh(0);
      wellbeing.load();
      wellbeing.touch();
      document.addEventListener('keydown', onKeydown);
      await nextTick();
      closeBtn.value?.focus();
    } else {
      document.removeEventListener('keydown', onKeydown);
    }
  },
  // a ficha pode já nascer aberta (`?heroSheet=1` antes de ela montar): sem `immediate` os registros não carregavam
  { immediate: true },
);
</script>

<style scoped>
.hero-sheet-overlay {
  --ink: hsl(25, 45%, 16%);
  --ink-soft: hsl(25, 32%, 28%);
  --line: rgba(92, 58, 30, 0.38);
  --slip: rgba(255, 249, 232, 0.62);
  /* medidas contra o papel: contraste de 3:1 e vizinhas que não se confundem no daltonismo */
  --vital-hp: #a51d34;
  --vital-energy: #9a6804;
  --vital-sanity: #5c3f8d;
  --vital-durability: #0e76aa;

  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  background: radial-gradient(ellipse at 50% 45%, rgba(60, 35, 15, 0.55) 0%, rgba(10, 6, 3, 0.9) 75%);
  backdrop-filter: blur(5px);
}

.hero-sheet {
  position: relative;
  display: grid;
  grid-template-columns: 17rem minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  gap: 1.75rem;
  box-sizing: border-box;
  width: min(66.5rem, 100%);
  height: min(49rem, 100%);
  padding: 1.5rem;
  color: var(--ink);
  font-family: var(--font-guild-body, sans-serif);
  border: 4px solid var(--guild-wood-mid, #5c3a1e);
  border-radius: 12px;
  /* o mesmo papel liso e claro da revisão semanal */
  background: radial-gradient(120% 90% at 50% 40%, #fbf1d8 0%, #f6e7c4 60%, #ead3a2 100%);
  box-shadow: 0 22px 40px rgba(0, 0, 0, 0.7);
}

.hero-sheet.is-simple {
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr);
  gap: 0.75rem;
  width: min(42rem, 100%);
  height: min(32rem, 100%);
}

.simple-title {
  margin: 0;
  font-family: var(--font-guild-title, serif);
  font-size: 1.8rem;
  font-weight: 400;
  line-height: 1.1;
}

.settings-btn,
.close-seal-btn {
  position: absolute;
  top: 1.3rem;
  z-index: 2;
  display: grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  padding: 0;
  background: none;
  border: 0;
  border-radius: 50%;
  cursor: pointer;
}

.settings-btn {
  right: 3.85rem;
  font-size: 1.15rem;
  line-height: 1;
}

.settings-btn:hover {
  background: hsla(35, 60%, 65%, 0.5);
}

.close-seal-btn {
  right: 1.3rem;
}

:is(.settings-btn, .close-seal-btn):focus-visible {
  outline: 2px solid hsl(38, 80%, 32%);
  outline-offset: 2px;
}

.hero-sheet-enter-active,
.hero-sheet-leave-active {
  transition: opacity 0.22s ease;
}
.hero-sheet-enter-active .hero-sheet,
.hero-sheet-leave-active .hero-sheet {
  transition: transform 0.22s ease;
}
.hero-sheet-enter-from,
.hero-sheet-leave-to {
  opacity: 0;
}
.hero-sheet-enter-from .hero-sheet,
.hero-sheet-leave-to .hero-sheet {
  transform: translateY(24px);
}

/* celular: a tela inteira, que rola */
html.is-phone .hero-sheet-overlay {
  padding: 0;
  background: #f6e7c4;
}

html.is-phone .hero-sheet {
  display: block;
  width: 100%;
  height: 100%;
  padding: calc(14px + env(safe-area-inset-top, 0px)) 16px calc(20px + env(safe-area-inset-bottom, 0px));
  overflow-y: auto;
  scroll-behavior: smooth;
  overscroll-behavior: contain;
  border: 0;
  border-radius: 0;
  box-shadow: none;
}

html.is-phone .simple-title {
  margin: 0 100px 12px 0;
  font-size: 1.5rem;
  line-height: 44px;
}

html.is-phone .settings-btn,
html.is-phone .close-seal-btn {
  top: calc(12px + env(safe-area-inset-top, 0px));
  width: 44px;
  height: 44px;
  margin: 0;
  padding: 0;
}

html.is-phone .settings-btn {
  right: 60px;
}

html.is-phone .close-seal-btn {
  right: 12px;
}

@media (prefers-reduced-motion: reduce) {
  html.is-phone .hero-sheet {
    scroll-behavior: auto;
  }

  .hero-sheet-enter-active,
  .hero-sheet-leave-active,
  .hero-sheet-enter-active .hero-sheet,
  .hero-sheet-leave-active .hero-sheet {
    transition: none;
  }
}
</style>
