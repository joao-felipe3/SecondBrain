<template>
  <main class="hero-house-page market-page">
    <header class="hero-house-header">
      <div class="hero-house-title-wrap">
        <NuxtLink to="/city" class="kitchen-back-link">← Athenodora</NuxtLink>
        <h1>🛒 Mercado &amp; Dia de Cozinhar</h1>
        <p class="hero-house-subtitle">
          Lista de compras somada do cardápio por setor, despensa simples com validade, preparo em lote e
          lembretes na véspera.
        </p>
      </div>

      <div class="hero-house-wings">
        <NuxtLink to="/home" class="wing-pill is-open" style="text-decoration: none">
          🍳 Ir para a Cozinha →
        </NuxtLink>
      </div>
    </header>

    <div v-if="notice" class="kitchen-banner is-notice" role="status">{{ notice }}</div>
    <div v-if="error" class="kitchen-banner is-error" role="alert">{{ error }}</div>

    <nav class="kitchen-tabs" role="tablist" aria-label="Seções do Mercado">
      <button
        type="button"
        role="tab"
        class="kitchen-tab"
        :class="{ 'is-active': activeTab === 'shopping' }"
        :aria-selected="activeTab === 'shopping'"
        @click="activeTab = 'shopping'"
      >
        🛒 Lista de Compras ({{ shopping?.totalItems ?? 0 }})
      </button>
      <button
        type="button"
        role="tab"
        class="kitchen-tab"
        :class="{ 'is-active': activeTab === 'pantry' }"
        :aria-selected="activeTab === 'pantry'"
        @click="activeTab = 'pantry'"
      >
        🥫 Despensa ({{ pantry?.items.length ?? 0 }})
      </button>
      <button
        type="button"
        role="tab"
        class="kitchen-tab"
        :class="{ 'is-active': activeTab === 'prep' }"
        :aria-selected="activeTab === 'prep'"
        @click="activeTab = 'prep'"
      >
        🥘 Dia de Cozinhar &amp; Véspera ({{ pendingReminders }})
      </button>
    </nav>

    <div v-if="loading && !shopping" class="kitchen-loading">Organizando as barracas do Mercado...</div>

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
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import '~/features/home/components/HeroHouse.css';
import { useMarketPrep } from '../composables/useMarketPrep';
import BatchPrepPanel from './BatchPrepPanel.vue';
import PantryPanel from './PantryPanel.vue';
import ShoppingListPanel from './ShoppingListPanel.vue';
import './MarketView.css';

const activeTab = ref<'shopping' | 'pantry' | 'prep'>('shopping');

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
} = useMarketPrep();

const pendingReminders = computed(
  () => prepPlan.value?.reminders.filter((r) => r.status === 'pending').length ?? 0,
);

onMounted(() => {
  void loadAll();
});
</script>
