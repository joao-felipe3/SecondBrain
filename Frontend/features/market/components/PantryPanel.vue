<template>
  <section class="kitchen-panel" aria-label="Despensa simples">
    <div class="kitchen-toolbar">
      <div class="recipe-filters">
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': filter === 'all' }"
          @click="filter = 'all'"
        >
          Tudo ({{ overview.items.length }})
        </button>
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': filter === 'expiring' }"
          @click="filter = 'expiring'"
        >
          ⚠️ Vence logo ({{ overview.expiringCount }})
        </button>
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': filter === 'low' }"
          @click="filter = 'low'"
        >
          📉 Acabando ({{ overview.lowCount }})
        </button>
      </div>

      <button type="button" class="kitchen-btn is-primary" @click="showForm = !showForm">
        {{ showForm ? 'Fechar' : '+ Item na despensa' }}
      </button>
    </div>

    <div
      v-if="overview.suggestedRecipes.length > 0"
      class="expiring-recipes-box"
      data-section="expiring-suggestions"
    >
      <h3>🍳 Receitas para aproveitar o que vence logo ou está acabando</h3>
      <ul class="template-list">
        <li v-for="sug in overview.suggestedRecipes" :key="sug.recipeId" class="template-item">
          <div>
            <strong>{{ sug.recipeTitle }}</strong>
            <span> Usa: {{ sug.matchedIngredients.join(', ') }} · ⏱️ {{ sug.prepMinutes }} min </span>
          </div>
          <NuxtLink to="/home" class="kitchen-btn is-secondary is-sm" style="text-decoration: none">
            Usar no cardápio
          </NuxtLink>
        </li>
      </ul>
    </div>

    <form v-if="showForm" class="recipe-form" @submit.prevent="submitItem">
      <h3>Novo item na despensa</h3>
      <div class="editor-grid">
        <label>
          <span>Ingrediente *</span>
          <input
            v-model="form.name"
            type="text"
            class="kitchen-input"
            required
            maxlength="100"
            placeholder="Ex.: Peito de frango, Ovos, Tomate"
          />
        </label>
        <label>
          <span>Quantidade</span>
          <input v-model.number="form.quantity" type="number" min="0" step="0.1" class="kitchen-input" />
        </label>
        <label>
          <span>Unidade</span>
          <input v-model="form.unit" type="text" class="kitchen-input" placeholder="g / kg / un" />
        </label>
        <label>
          <span>Setor</span>
          <select v-model="form.aisle" class="kitchen-select">
            <option v-for="(label, key) in AISLE_LABELS" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
        <label>
          <span>Onde está guardado</span>
          <select v-model="form.storageLocation" class="kitchen-select">
            <option v-for="(label, key) in STORAGE_LABELS" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
        <label>
          <span>Validade (opcional)</span>
          <input v-model="form.expiresOn" type="date" class="kitchen-input" />
        </label>
      </div>
      <div class="editor-footer">
        <button type="submit" class="kitchen-btn is-primary" :disabled="busy || !form.name.trim()">
          Salvar na despensa
        </button>
      </div>
    </form>

    <div v-if="filteredItems.length > 0" class="recipes-grid">
      <article
        v-for="item in filteredItems"
        :key="item.id"
        class="recipe-card"
        :class="{
          'is-expiring': item.expiryState === 'expiring_soon' || item.expiryState === 'expired',
        }"
      >
        <header class="recipe-card-head">
          <div>
            <h4>{{ item.name }}</h4>
            <p class="kitchen-muted">
              {{ item.quantity }} {{ item.unit }} · {{ STORAGE_LABELS[item.storageLocation] }} ·
              {{ AISLE_LABELS[item.aisle] }}
            </p>
          </div>
          <button
            type="button"
            class="kitchen-btn is-ghost is-xs"
            :disabled="busy"
            aria-label="Remover da despensa"
            @click="emit('delete-item', item.id)"
          >
            🗑️
          </button>
        </header>

        <div class="slot-context-row">
          <span v-if="item.expiryState === 'expired'" class="slot-badge is-danger">
            ⚠️ Vencido ({{ formatShortDate(item.expiresOn || '') }})
          </span>
          <span v-else-if="item.expiryState === 'expiring_soon'" class="slot-badge is-plan-b">
            ⏰ Vence em {{ item.daysLeft }}d ({{ formatShortDate(item.expiresOn || '') }})
          </span>
          <span v-else-if="item.expiresOn" class="context-chip">
            Validade: {{ formatShortDate(item.expiresOn) }}
          </span>
        </div>

        <div class="slot-quick-actions">
          <select
            :value="item.status"
            class="kitchen-select is-xs"
            :aria-label="`Status de ${item.name}`"
            :disabled="busy"
            @change="onStatusChange(item.id, $event)"
          >
            <option v-for="(label, key) in PANTRY_STATUS_LABELS" :key="key" :value="key">
              {{ label }}
            </option>
          </select>
        </div>
      </article>
    </div>

    <div v-else class="kitchen-empty">
      <p>
        Nenhum item nesta visão da despensa. Cadastre o que já tem em casa para a lista de compras
        descontar automaticamente!
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { AISLE_LABELS, formatShortDate, type GroceryAisle } from '~/features/home/kitchen.types';
import {
  PANTRY_STATUS_LABELS,
  STORAGE_LABELS,
  type PantryLocation,
  type PantryOverview,
  type PantryStatus,
} from '../market.types';

const props = defineProps<{
  overview: PantryOverview;
  busy: boolean;
}>();

const emit = defineEmits<{
  'add-item': [payload: Record<string, unknown>];
  'update-item': [id: string, payload: Record<string, unknown>];
  'delete-item': [id: string];
}>();

const filter = ref<'all' | 'expiring' | 'low'>('all');
const showForm = ref(false);

const form = reactive({
  name: '',
  quantity: 1,
  unit: 'un',
  aisle: 'produce' as GroceryAisle,
  storageLocation: 'fridge' as PantryLocation,
  expiresOn: '',
});

const filteredItems = computed(() =>
  props.overview.items.filter((i) => {
    if (filter.value === 'expiring') {
      return i.expiryState === 'expiring_soon' || i.expiryState === 'expired';
    }
    if (filter.value === 'low') return i.status === 'low' || i.status === 'out';
    return true;
  }),
);

function submitItem() {
  if (!form.name.trim()) return;
  emit('add-item', {
    name: form.name.trim(),
    quantity: form.quantity,
    unit: form.unit.trim() || 'un',
    aisle: form.aisle,
    storageLocation: form.storageLocation,
    expiresOn: form.expiresOn || null,
    status: 'in_stock',
  });
  form.name = '';
  form.quantity = 1;
  form.expiresOn = '';
  showForm.value = false;
}

function onStatusChange(id: string, event: Event) {
  const status = (event.target as HTMLSelectElement).value as PantryStatus;
  emit('update-item', id, { status });
}
</script>
