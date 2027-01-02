<template>
  <div>
    <PhoneMarket v-if="isPhone" :market="market" />
    <main
      v-if="!isPhone"
      v-show="isPhone === false"
      class="hero-house-page market-page"
      :class="{ 'is-room': isRoom }"
    >
      <!-- No computador é o Mercado pintado: o conteúdo vai no quadro da barraca e os objetos trocam de aba -->
      <div class="kitchen-stage">
        <img
          v-if="isRoom"
          class="kitchen-bg"
          :src="ROOM_URL"
          alt=""
          decoding="async"
          draggable="false"
        />
        <header class="hero-house-header">
          <div class="hero-house-title-wrap">
            <NuxtLink to="/city" class="kitchen-back-link">← Athenodora</NuxtLink>
            <h1>🛒 Mercado &amp; Dia de Cozinhar</h1>
            <p class="hero-house-subtitle">
              Lista de compras somada do cardápio por setor, despensa simples com validade, preparo em
              lote e lembretes na véspera.
            </p>
          </div>

          <div class="hero-house-wings">
            <NuxtLink to="/home" class="wing-pill is-open is-home-sign" style="text-decoration: none">
              <span class="kitchen-tag">🍳 {{ isRoom ? 'Cozinha' : 'Ir para a Cozinha' }} →</span>
            </NuxtLink>
          </div>
        </header>

        <nav class="kitchen-tabs" role="tablist" aria-label="Seções do Mercado">
          <button
            type="button"
            role="tab"
            class="kitchen-tab"
            data-tab="shopping"
            :class="{ 'is-active': activeTab === 'shopping' }"
            :aria-selected="activeTab === 'shopping'"
            @click="activeTab = 'shopping'"
          >
            <span class="kitchen-tag">🛒 Lista de Compras ({{ shopping?.totalItems ?? 0 }})</span>
          </button>
          <button
            type="button"
            role="tab"
            class="kitchen-tab"
            data-tab="pantry"
            :class="{ 'is-active': activeTab === 'pantry' }"
            :aria-selected="activeTab === 'pantry'"
            @click="activeTab = 'pantry'"
          >
            <span class="kitchen-tag">🥫 Despensa ({{ pantry?.items.length ?? 0 }})</span>
          </button>
          <button
            type="button"
            role="tab"
            class="kitchen-tab"
            data-tab="prep"
            :class="{ 'is-active': activeTab === 'prep' }"
            :aria-selected="activeTab === 'prep'"
            @click="activeTab = 'prep'"
          >
            <span class="kitchen-tag">🥘 Dia de Cozinhar &amp; Véspera ({{ pendingReminders }})</span>
          </button>
        </nav>

        <div
          ref="board"
          class="kitchen-board"
          :style="{ '--page': page }"
          @focusin="follow"
          @wheel="isRoom && roll($event)"
        >
          <div class="kitchen-board-sheet">
            <div v-if="notice" class="kitchen-banner is-notice" role="status">{{ notice }}</div>
            <div v-if="error" class="kitchen-banner is-error" role="alert">{{ error }}</div>

            <div v-if="loading && !shopping" class="kitchen-loading">
              Organizando as barracas do Mercado...
            </div>

            <ShoppingListPanel
              v-else-if="activeTab === 'shopping' && shopping"
              :list="shopping"
              :busy="busy"
              @step-week="stepWeek"
              @regenerate="regenerateShopping"
              @add-item="addShoppingItem"
              @toggle-item="toggleShoppingItem"
              @remove-item="removeShoppingItem"
            />

            <PantryPanel
              v-else-if="activeTab === 'pantry' && pantry"
              :overview="pantry"
              :busy="busy"
              @add-item="addPantryItem"
              @update-item="updatePantryItem"
              @delete-item="deletePantryItem"
            />

            <BatchPrepPanel
              v-else-if="activeTab === 'prep' && prepPlan"
              :plan="prepPlan"
              :busy="busy"
              @generate-prep="generatePrepPlan"
              @reserve-routine="reservePrepBlock"
              @toggle-step="togglePrepStep"
              @update-reminder="updateReminder"
              @add-reminder="addReminder"
            />
          </div>
          <div
            v-if="isRoom && count > 1"
            class="kitchen-pager"
            role="group"
            aria-label="Páginas do quadro"
          >
            <button type="button" aria-label="Página anterior" :disabled="!page" @click="turn(-1)">
              ←
            </button>
            <span role="status">Página {{ page + 1 }} de {{ count }}</span>
            <button
              type="button"
              aria-label="Próxima página"
              :disabled="page === count - 1"
              @click="turn(1)"
            >
              →
            </button>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useColumnPages } from '~/composables/ui/useColumnPages';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import '~/features/home/components/HeroHouse.css';
import '~/features/home/components/KitchenRoom.css';
import { useMarketPrep } from '../composables/useMarketPrep';
import BatchPrepPanel from './BatchPrepPanel.vue';
import PantryPanel from './PantryPanel.vue';
import PhoneMarket from './PhoneMarket.vue';
import ShoppingListPanel from './ShoppingListPanel.vue';
import './MarketView.css';
import './MarketRoom.css';

const ROOM_URL = '/imagens/Mercado-expandido.webp';
const { isPhone } = usePhoneLayout();
const isRoom = computed(() => isPhone.value === false);
const board = ref<HTMLElement | null>(null);
const { page, count, turn, follow, roll } = useColumnPages(board);

const activeTab = ref<'shopping' | 'pantry' | 'prep'>('shopping');

const market = useMarketPrep();
const {
  pantry,
  shopping,
  prepPlan,
  loading,
  busy,
  notice,
  error,
  loadAll,
  stepWeek,
  regenerateShopping,
  addShoppingItem,
  toggleShoppingItem,
  removeShoppingItem,
  addPantryItem,
  updatePantryItem,
  deletePantryItem,
  generatePrepPlan,
  reservePrepBlock,
  togglePrepStep,
  updateReminder,
  addReminder,
} = market;

const pendingReminders = computed(
  () => prepPlan.value?.reminders.filter((r) => r.status === 'pending').length ?? 0,
);

// outra aba começa na primeira página
watch(activeTab, () => turn(-page.value));

onMounted(() => {
  void loadAll();
});
</script>
