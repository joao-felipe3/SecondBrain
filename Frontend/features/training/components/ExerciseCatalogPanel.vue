<template>
  <section class="kitchen-panel" aria-label="Catálogo de exercícios">
    <div class="kitchen-toolbar">
      <div class="recipe-filters">
        <input
          v-model="search"
          type="search"
          class="kitchen-input"
          placeholder="Buscar exercício, equipamento ou substituto..."
          aria-label="Buscar exercícios"
        />
        <select v-model="muscleFilter" class="kitchen-select" aria-label="Filtrar por grupo muscular">
          <option value="all">Todos os grupos</option>
          <option v-for="(label, key) in MUSCLE_LABELS" :key="key" :value="key">{{ label }}</option>
        </select>
      </div>

      <div class="kitchen-actions">
        <button
          type="button"
          class="kitchen-btn is-secondary"
          :disabled="busy"
          data-action="seed-exercises"
          @click="emit('seed-catalog')"
        >
          ✨ Carregar catálogo base
        </button>
        <button type="button" class="kitchen-btn is-primary" @click="openNewForm">
          {{ showForm ? 'Fechar' : '+ Novo exercício' }}
        </button>
      </div>
    </div>

    <form v-if="showForm" class="recipe-form" @submit.prevent="submitExercise">
      <h3>{{ editingId ? 'Editar exercício' : 'Novo exercício no catálogo' }}</h3>
      <div class="editor-grid">
        <label>
          <span>Nome do exercício *</span>
          <input
            v-model="form.name"
            type="text"
            class="kitchen-input"
            required
            maxlength="120"
            placeholder="Ex.: Agachamento búlgaro"
          />
        </label>
        <label>
          <span>Grupo muscular principal</span>
          <select v-model="form.muscleGroup" class="kitchen-select">
            <option v-for="(label, key) in MUSCLE_LABELS" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
        <label>
          <span>Equipamentos (separados por vírgula)</span>
          <input
            v-model="form.equipmentText"
            type="text"
            class="kitchen-input"
            placeholder="Ex.: halteres, banco"
          />
        </label>
        <label>
          <span>Substitutos (separados por vírgula)</span>
          <input
            v-model="form.substitutesText"
            type="text"
            class="kitchen-input"
            placeholder="Ex.: Afundo, Leg press unilateral"
          />
        </label>
      </div>
      <label>
        <span>Observações técnicas / cuidados</span>
        <input
          v-model="form.notes"
          type="text"
          class="kitchen-input"
          maxlength="500"
          placeholder="Ex.: Manter joelho alinhado com o pé"
        />
      </label>
      <div class="editor-footer">
        <button type="submit" class="kitchen-btn is-primary" :disabled="busy || !form.name.trim()">
          {{ editingId ? 'Salvar alterações' : 'Adicionar exercício' }}
        </button>
      </div>
    </form>

    <div v-if="filtered.length > 0" class="recipes-grid">
      <article v-for="ex in filtered" :key="ex.id" class="recipe-card">
        <header class="recipe-card-head">
          <div>
            <h4>{{ ex.name }}</h4>
            <p class="kitchen-muted">{{ MUSCLE_LABELS[ex.muscleGroup] }}</p>
          </div>
          <div class="recipe-card-actions">
            <button type="button" class="kitchen-btn is-ghost is-xs" @click="startEdit(ex)">
              Editar
            </button>
            <button
              type="button"
              class="kitchen-btn is-ghost is-xs"
              aria-label="Remover exercício"
              :disabled="busy"
              @click="emit('delete-exercise', ex.id)"
            >
              🗑️
            </button>
          </div>
        </header>

        <div v-if="ex.equipment.length > 0" class="slot-context-row">
          <span v-for="eq in ex.equipment" :key="eq" class="context-chip">🏋️ {{ eq }}</span>
        </div>

        <p v-if="ex.notes" class="kitchen-muted">{{ ex.notes }}</p>
        <p v-if="ex.substitutes.length > 0" class="recipe-ingredients-preview">
          <strong>Substitutos:</strong> {{ ex.substitutes.join(', ') }}
        </p>
      </article>
    </div>

    <div v-else class="kitchen-empty">
      <p>
        Nenhum exercício encontrado. Clique em <strong>"Carregar catálogo base"</strong> para começar com
        exercícios prontos e substitutos, ou cadastre os seus.
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { MUSCLE_LABELS, type ExerciseItem, type MuscleGroup } from '../training.types';

const props = defineProps<{
  exercises: ExerciseItem[];
  busy: boolean;
}>();

const emit = defineEmits<{
  'seed-catalog': [];
  'create-exercise': [payload: Record<string, unknown>];
  'update-exercise': [id: string, payload: Record<string, unknown>];
  'delete-exercise': [id: string];
}>();

const search = ref('');
const muscleFilter = ref<'all' | MuscleGroup>('all');
const showForm = ref(false);
const editingId = ref<string | null>(null);

const form = reactive({
  name: '',
  muscleGroup: 'quads' as MuscleGroup,
  equipmentText: '',
  substitutesText: '',
  notes: '',
});

const splitCsv = (s: string) =>
  s
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase();
  return props.exercises.filter((ex) => {
    if (muscleFilter.value !== 'all' && ex.muscleGroup !== muscleFilter.value) return false;
    if (!q) return true;
    return (
      ex.name.toLowerCase().includes(q) ||
      ex.notes.toLowerCase().includes(q) ||
      ex.equipment.some((e) => e.toLowerCase().includes(q)) ||
      ex.substitutes.some((s) => s.toLowerCase().includes(q))
    );
  });
});

function openNewForm() {
  if (showForm.value && !editingId.value) {
    showForm.value = false;
    return;
  }
  editingId.value = null;
  form.name = '';
  form.muscleGroup = 'quads';
  form.equipmentText = '';
  form.substitutesText = '';
  form.notes = '';
  showForm.value = true;
}

function startEdit(ex: ExerciseItem) {
  editingId.value = ex.id;
  form.name = ex.name;
  form.muscleGroup = ex.muscleGroup;
  form.equipmentText = ex.equipment.join(', ');
  form.substitutesText = ex.substitutes.join(', ');
  form.notes = ex.notes;
  showForm.value = true;
}

function submitExercise() {
  if (!form.name.trim()) return;
  const payload = {
    name: form.name.trim(),
    muscleGroup: form.muscleGroup,
    equipment: splitCsv(form.equipmentText),
    substitutes: splitCsv(form.substitutesText),
    notes: form.notes.trim(),
    isCardio: form.muscleGroup === 'cardio',
  };
  if (editingId.value) {
    emit('update-exercise', editingId.value, payload);
  } else {
    emit('create-exercise', payload);
  }
  showForm.value = false;
}
</script>
