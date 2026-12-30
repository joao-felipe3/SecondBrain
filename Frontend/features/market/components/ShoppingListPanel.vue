<template>
  <section class="kitchen-panel" aria-label="Lista de compras semanal">
    <div class="kitchen-toolbar">
      <div class="week-nav">
        <button
          type="button"
          class="kitchen-btn is-ghost"
          :disabled="busy"
          @click="emit('step-week', -1)"
        >
          ← Anterior
        </button>
        <div class="week-nav-label">
          <strong>Semana de {{ formatShortDate(list.weekStart) }}</strong>
          <span>{{ list.checkedItems }}/{{ list.totalItems }} itens no carrinho</span>
        </div>
        <button
          type="button"
          class="kitchen-btn is-ghost"
          :disabled="busy"
          @click="emit('step-week', 1)"
        >
          Próxima →
        </button>
      </div>

      <div class="kitchen-actions">
        <label class="kitchen-checkbox">
          <input v-model="autoSendToPantry" type="checkbox" />
          <span>Enviar comprado para a Despensa</span>
        </label>
        <button
          type="button"
          class="kitchen-btn is-secondary"
          :disabled="busy"
          data-action="regenerate-shopping"
          @click="emit('regenerate')"
        >
          🔄 Atualizar do cardápio
        </button>
      </div>
    </div>

    <form class="market-quick-form" @submit.prevent="submitManual">
      <input
        v-model="manual.name"
        type="text"
        class="kitchen-input"
        placeholder="Adicionar item avulso (ex.: Azeite, Café)..."
        maxlength="100"
        aria-label="Nome do item manual"
      />
      <input
        v-model.number="manual.quantity"
        type="number"
        min="0.1"
        step="0.1"
        class="kitchen-input is-narrow"
        aria-label="Quantidade"
      />
      <input
        v-model="manual.unit"
        type="text"
        class="kitchen-input is-narrow"
        placeholder="un / g"
        maxlength="32"
      />
      <select v-model="manual.aisle" class="kitchen-select" aria-label="Setor do mercado">
        <option v-for="(label, key) in AISLE_LABELS" :key="key" :value="key">{{ label }}</option>
      </select>
      <button type="submit" class="kitchen-btn is-primary" :disabled="busy || !manual.name.trim()">
        + Adicionar
      </button>
    </form>

    <div v-if="groupedByAisle.length > 0" class="aisle-grid">
      <article
        v-for="group in groupedByAisle"
        :key="group.aisle"
        class="aisle-card"
        :data-aisle="group.aisle"
      >
        <header class="meal-day-head">
          <h3>{{ AISLE_LABELS[group.aisle] }}</h3>
          <span class="day-progress-pill">{{ group.items.length }}</span>
        </header>

        <ul class="market-item-list">
          <li
            v-for="item in group.items"
            :key="item.id"
            class="market-item-row"
            :class="{ 'is-checked': item.checked }"
          >
            <label class="market-item-main">
              <input
                type="checkbox"
                :checked="item.checked"
                :disabled="busy"
                :data-shopping-check="item.id"
                @change="onToggle(item, $event)"
              />
              <div>
                <strong>{{ item.name }} · {{ item.quantity }} {{ item.unit }}</strong>
                <span v-if="item.pantryDeducted > 0" class="market-deducted">
                  (já descontado {{ item.pantryDeducted }} {{ item.unit }} da despensa)
                </span>
                <span v-if="item.recipeTitles.length > 0" class="kitchen-muted">
                  Para: {{ item.recipeTitles.join(', ') }}
                </span>
                <span v-if="item.addedToPantry" class="context-chip">🥫 Na despensa</span>
              </div>
            </label>

            <button
              type="button"
              class="kitchen-btn is-ghost is-xs"
              :disabled="busy"
              aria-label="Remover item"
              @click="emit('remove-item', item.id)"
            >
              ✕
            </button>
          </li>
        </ul>
      </article>
    </div>

    <div v-else class="kitchen-empty">
      <p>
        Nenhum item pendente para comprar nesta semana! Se ainda não montou o cardápio com receitas, vá à
        <NuxtLink to="/home" class="kitchen-back-link">Cozinha</NuxtLink> ou adicione itens avulsos
        acima.
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { AISLE_LABELS, formatShortDate, type GroceryAisle } from '~/features/home/kitchen.types';
import type { ShoppingList, ShoppingListItem } from '../market.types';

const props = defineProps<{
  list: ShoppingList;
  busy: boolean;
}>();

const emit = defineEmits<{
  'step-week': [delta: number];
  regenerate: [];
  'add-item': [payload: Record<string, unknown>];
  'toggle-item': [itemId: string, checked: boolean, sendToPantry: boolean];
  'remove-item': [itemId: string];
}>();

const autoSendToPantry = ref(true);
const manual = reactive({
  name: '',
  quantity: 1,
  unit: 'un',
  aisle: 'pantry' as GroceryAisle,
});

const groupedByAisle = computed(() => {
  const map = new Map<GroceryAisle, ShoppingListItem[]>();
  for (const item of props.list.items) {
    const bucket = map.get(item.aisle) ?? [];
    bucket.push(item);
    map.set(item.aisle, bucket);
  }
  return [...map.entries()].map(([aisle, items]) => ({ aisle, items }));
});

function submitManual() {
  if (!manual.name.trim()) return;
  emit('add-item', {
    name: manual.name.trim(),
    quantity: manual.quantity,
    unit: manual.unit.trim() || 'un',
    aisle: manual.aisle,
  });
  manual.name = '';
  manual.quantity = 1;
}

function onToggle(item: ShoppingListItem, event: Event) {
  const checked = (event.target as HTMLInputElement).checked;
  emit('toggle-item', item.id, checked, checked && autoSendToPantry.value);
}
</script>
