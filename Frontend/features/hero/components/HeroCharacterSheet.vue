<!--
  Ficha do Aventureiro: quem é o herói à esquerda (`HeroSheetCard`) e cinco abas à direita (`HeroSheetTabs`). O tamanho é
  fixo: trocar de aba não faz a ficha pular, e o que não cabe vira página em vez de rolagem. No celular, a ficha é a tela
  inteira e rola.
-->
<template>
  <Teleport to="body">
    <Transition name="paper-sheet">
      <div v-if="player.isSheetOpen" class="sheet-overlay" @click.self="player.closeSheet()">
        <div
          class="paper-sheet hero-sheet"
          :class="{ 'is-simple': !gameOn }"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hero-sheet-title"
        >
          <button
            type="button"
            class="sheet-corner settings-btn"
            title="Configurações: avisos, foco, planejamento e jogo"
            aria-label="Abrir as configurações"
            @click="openSettings()"
          >
            ⚙️
          </button>
          <button
            ref="closeBtn"
            type="button"
            class="sheet-corner sheet-close"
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

<style scoped src="~/assets/css/sheet-frame.css"></style>
<style scoped>
.sheet-overlay {
  z-index: 9999;
}

.hero-sheet {
  /* medidas contra o papel: contraste de 3:1 e vizinhas que não se confundem no daltonismo */
  --vital-hp: #a51d34;
  --vital-energy: #9a6804;
  --vital-sanity: #5c3f8d;
  --vital-durability: #0e76aa;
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

.settings-btn {
  right: 3.85rem;
  font-size: 1.15rem;
  line-height: 1;
}

.settings-btn:hover {
  background: hsla(35, 60%, 65%, 0.5);
}

html.is-phone .simple-title {
  margin: 0 100px 12px 0;
  font-size: 1.5rem;
  line-height: 44px;
}

html.is-phone .settings-btn {
  right: 60px;
}
</style>
