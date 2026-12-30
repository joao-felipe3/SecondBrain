<template>
  <section class="kitchen-panel" aria-label="Livro de receitas">
    <div class="kitchen-toolbar">
      <div class="recipe-filters">
        <input
          v-model="search"
          type="search"
          class="kitchen-input"
          placeholder="Buscar receita ou ingrediente..."
          aria-label="Buscar receitas"
        />
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': filter === 'all' }"
          @click="filter = 'all'"
        >
          Todas ({{ recipes.length }})
        </button>
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': filter === 'planB' }"
          @click="filter = 'planB'"
        >
          ⚡ Plano B
        </button>
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': filter === 'portable' }"
          @click="filter = 'portable'"
        >
          🥡 Marmita
        </button>
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': filter === 'freeze' }"
          @click="filter = 'freeze'"
        >
          ❄️ Congelável
        </button>
      </div>

      <button type="button" class="kitchen-btn is-primary" @click="openNewForm">
        {{ showForm ? 'Fechar formulário' : '+ Nova receita' }}
      </button>
    </div>

    <form v-if="showForm" class="recipe-form" @submit.prevent="submitRecipe">
      <h3>{{ editingId ? 'Editar receita' : 'Nova receita da Cozinha' }}</h3>

      <div class="editor-grid">
        <label>
          <span>Nome da receita *</span>
          <input
            v-model="form.title"
            type="text"
            class="kitchen-input"
            required
            maxlength="120"
            placeholder="Ex.: Frango desfiado com abóbora"
          />
        </label>

        <label>
          <span>Tempo de preparo (min)</span>
          <input
            v-model.number="form.prepMinutes"
            type="number"
            min="1"
            max="480"
            class="kitchen-input"
          />
        </label>

        <label>
          <span>Rendimento (porções)</span>
          <input v-model.number="form.servings" type="number" min="1" max="50" class="kitchen-input" />
        </label>

        <label v-if="!numberlessMode">
          <span>Custo aproximado (R$)</span>
          <input
            v-model.number="form.estimatedCostBrl"
            type="number"
            min="0"
            step="0.5"
            class="kitchen-input"
            placeholder="Opcional"
          />
        </label>

        <label>
          <span>Validade na geladeira (dias)</span>
          <input
            v-model.number="form.shelfLifeDays"
            type="number"
            min="1"
            max="30"
            class="kitchen-input"
            placeholder="Ex.: 4"
          />
        </label>

        <label>
          <span>Validade no congelador (dias)</span>
          <input
            v-model.number="form.freezerDays"
            type="number"
            min="1"
            max="365"
            class="kitchen-input"
            placeholder="Ex.: 60"
          />
        </label>
      </div>

      <div class="recipe-flags">
        <label class="kitchen-checkbox">
          <input v-model="form.canFreeze" type="checkbox" />
          <span>❄️ Pode congelar</span>
        </label>
        <label class="kitchen-checkbox">
          <input v-model="form.portable" type="checkbox" />
          <span>🥡 Pode levar (marmita)</span>
        </label>
        <label class="kitchen-checkbox">
          <input v-model="form.needsReheat" type="checkbox" />
          <span>🔥 Precisa esquentar</span>
        </label>
        <label class="kitchen-checkbox">
          <input v-model="form.isPlanB" type="checkbox" />
          <span>⚡ Opção rápida / Plano B</span>
        </label>
      </div>

      <div class="ingredients-section">
        <div class="ingredients-head">
          <strong>Ingredientes (já separados por setor para o Mercado)</strong>
          <button type="button" class="kitchen-btn is-ghost is-xs" @click="addIngredient">
            + Ingrediente
          </button>
        </div>
        <div v-for="(ing, idx) in form.ingredients" :key="idx" class="ingredient-row">
          <input
            v-model="ing.name"
            type="text"
            class="kitchen-input"
            placeholder="Ingrediente"
            maxlength="100"
          />
          <input
            v-model.number="ing.quantity"
            type="number"
            min="0"
            step="0.1"
            class="kitchen-input is-narrow"
            aria-label="Quantidade"
          />
          <input
            v-model="ing.unit"
            type="text"
            class="kitchen-input is-narrow"
            placeholder="g / un"
            maxlength="32"
          />
          <select v-model="ing.aisle" class="kitchen-select">
            <option v-for="(label, key) in AISLE_LABELS" :key="key" :value="key">
              {{ label }}
            </option>
          </select>
          <button
            type="button"
            class="kitchen-btn is-ghost is-xs"
            aria-label="Remover ingrediente"
            @click="form.ingredients.splice(idx, 1)"
          >
            ✕
          </button>
        </div>
      </div>

      <label>
        <span>Modo de preparo ou observações</span>
        <textarea
          v-model="form.instructions"
          rows="3"
          class="kitchen-input"
          placeholder="Passos curtos ou dicas para cozinhar em lote..."
          maxlength="4000"
        />
      </label>

      <div class="editor-footer">
        <button type="submit" class="kitchen-btn is-primary" :disabled="busy || !form.title.trim()">
          {{ editingId ? 'Salvar alterações' : 'Adicionar receita' }}
        </button>
        <button type="button" class="kitchen-btn is-ghost" @click="showForm = false">Cancelar</button>
      </div>
    </form>

    <div v-if="filteredRecipes.length > 0" class="recipes-grid">
      <article v-for="recipe in filteredRecipes" :key="recipe.id" class="recipe-card">
        <header class="recipe-card-head">
          <div>
            <h4>{{ recipe.title }}</h4>
            <p class="kitchen-muted">
              ⏱️ {{ recipe.prepMinutes }} min · 🍽️ {{ recipe.servings }} porções
              <template v-if="!numberlessMode && recipe.estimatedCostBrl !== null">
                · R$ {{ recipe.estimatedCostBrl.toFixed(2) }}
              </template>
            </p>
          </div>
          <div class="recipe-card-actions">
            <button type="button" class="kitchen-btn is-ghost is-xs" @click="startEdit(recipe)">
              Editar
            </button>
            <button
              type="button"
              class="kitchen-btn is-ghost is-xs"
              :disabled="busy"
              aria-label="Excluir receita"
              @click="emit('delete-recipe', recipe.id)"
            >
              🗑️
            </button>
          </div>
        </header>

        <div class="slot-context-row">
          <span v-if="recipe.isPlanB" class="slot-badge is-plan-b">⚡ Plano B</span>
          <span v-if="recipe.portable" class="context-chip">🥡 Marmita</span>
          <span v-if="recipe.canFreeze" class="context-chip">
            ❄️ Congela{{ recipe.freezerDays ? ` (${recipe.freezerDays}d)` : '' }}
          </span>
          <span v-if="recipe.shelfLifeDays" class="context-chip">
            🧊 Geladeira {{ recipe.shelfLifeDays }}d
          </span>
          <span v-if="recipe.needsReheat" class="context-chip">🔥 Precisa esquentar</span>
        </div>

        <p v-if="recipe.ingredients.length > 0" class="recipe-ingredients-preview">
          <strong>Ingredientes:</strong>
          {{ recipe.ingredients.map((i) => `${i.name} (${i.quantity} ${i.unit})`).join(', ') }}
        </p>
      </article>
    </div>

    <div v-else class="kitchen-empty">
      <p>
        Nenhuma receita encontrada. Cadastre 3 ou 4 refeições que você já faz na prática (e 1 opção
        rápida de <strong>Plano B</strong>) para montar sua semana em minutos.
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import {
  AISLE_LABELS,
  type GroceryAisle,
  type NutritionRecipe,
  type RecipeIngredient,
} from '../kitchen.types';

const props = defineProps<{
  recipes: NutritionRecipe[];
  numberlessMode: boolean;
  busy: boolean;
}>();

const emit = defineEmits<{
  'create-recipe': [payload: Partial<NutritionRecipe>];
  'update-recipe': [id: string, payload: Partial<NutritionRecipe>];
  'delete-recipe': [id: string];
}>();

const search = ref('');
const filter = ref<'all' | 'planB' | 'portable' | 'freeze'>('all');
const showForm = ref(false);
const editingId = ref<string | null>(null);

const form = reactive({
  title: '',
  prepMinutes: 20,
  servings: 2,
  estimatedCostBrl: null as number | null,
  shelfLifeDays: 4 as number | null,
  freezerDays: null as number | null,
  canFreeze: false,
  portable: true,
  needsReheat: true,
  isPlanB: false,
  instructions: '',
  ingredients: [] as RecipeIngredient[],
});

const filteredRecipes = computed(() => {
  const q = search.value.trim().toLowerCase();
  return props.recipes.filter((r) => {
    if (filter.value === 'planB' && !r.isPlanB) return false;
    if (filter.value === 'portable' && !r.portable) return false;
    if (filter.value === 'freeze' && !r.canFreeze) return false;
    if (!q) return true;
    return (
      r.title.toLowerCase().includes(q) ||
      r.ingredients.some((i) => i.name.toLowerCase().includes(q)) ||
      r.tags.some((t) => t.toLowerCase().includes(q))
    );
  });
});

function resetForm() {
  editingId.value = null;
  form.title = '';
  form.prepMinutes = 20;
  form.servings = 2;
  form.estimatedCostBrl = null;
  form.shelfLifeDays = 4;
  form.freezerDays = null;
  form.canFreeze = false;
  form.portable = true;
  form.needsReheat = true;
  form.isPlanB = false;
  form.instructions = '';
  form.ingredients = [{ name: '', quantity: 1, unit: 'un', aisle: 'pantry' }];
}

function openNewForm() {
  if (showForm.value && !editingId.value) {
    showForm.value = false;
    return;
  }
  resetForm();
  showForm.value = true;
}

function startEdit(recipe: NutritionRecipe) {
  editingId.value = recipe.id;
  form.title = recipe.title;
  form.prepMinutes = recipe.prepMinutes;
  form.servings = recipe.servings;
  form.estimatedCostBrl = recipe.estimatedCostBrl;
  form.shelfLifeDays = recipe.shelfLifeDays;
  form.freezerDays = recipe.freezerDays;
  form.canFreeze = recipe.canFreeze;
  form.portable = recipe.portable;
  form.needsReheat = recipe.needsReheat;
  form.isPlanB = recipe.isPlanB;
  form.instructions = recipe.instructions;
  form.ingredients = recipe.ingredients.map((i) => ({ ...i }));
  showForm.value = true;
}

function addIngredient() {
  form.ingredients.push({ name: '', quantity: 1, unit: 'un', aisle: 'produce' as GroceryAisle });
}

function submitRecipe() {
  const payload: Partial<NutritionRecipe> = {
    title: form.title.trim(),
    prepMinutes: form.prepMinutes,
    servings: form.servings,
    estimatedCostBrl:
      typeof form.estimatedCostBrl === 'number' && Number.isFinite(form.estimatedCostBrl)
        ? form.estimatedCostBrl
        : null,
    shelfLifeDays:
      typeof form.shelfLifeDays === 'number' && Number.isFinite(form.shelfLifeDays)
        ? form.shelfLifeDays
        : null,
    freezerDays:
      typeof form.freezerDays === 'number' && Number.isFinite(form.freezerDays)
        ? form.freezerDays
        : null,
    canFreeze: form.canFreeze,
    portable: form.portable,
    needsReheat: form.needsReheat,
    isPlanB: form.isPlanB,
    instructions: form.instructions.trim(),
    ingredients: form.ingredients.filter((i) => i.name.trim().length > 0),
  };

  if (editingId.value) {
    emit('update-recipe', editingId.value, payload);
  } else {
    emit('create-recipe', payload);
  }
  showForm.value = false;
}
</script>
