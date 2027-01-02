<!-- O catálogo de exercícios no celular: procurar, filtrar por músculo e abrir a ficha de cada um. -->
<template>
  <PhoneAcademyPage
    title="Exercícios"
    :sub="exercises.length ? `${exercises.length} no catálogo` : 'Catálogo vazio'"
    art="training-arms"
    back-label="Voltar ao Campo de Treino"
    @close="$emit('close')"
  >
    <template v-if="exercises.length" #top>
      <label class="find">
        <Search :size="17" aria-hidden="true" />
        <input
          v-model="search"
          class="lf-input"
          type="search"
          enterkeyhint="search"
          aria-label="Procurar exercício"
          placeholder="Nome, aparelho ou substituto"
        />
      </label>
      <div class="tp-chips is-sliding filters" role="group" aria-label="Músculo">
        <button
          v-for="item in filters"
          :key="item.id"
          type="button"
          :aria-pressed="filter === item.id"
          @click="filter = item.id"
        >
          {{ item.label }}<em>{{ item.count }}</em>
        </button>
      </div>
    </template>

    <div v-if="!exercises.length" class="lf-blank">
      <PhoneTrainingMedal name="armor" />
      <p>
        <strong>Nenhum exercício ainda</strong>
        Comece com os exercícios mais comuns e ajuste depois, ou cadastre os seus.
      </p>
      <button type="button" class="lf-go" :disabled="busy" @click="seedCatalog">
        {{ busy ? 'Trazendo…' : 'Trazer os mais comuns' }}
      </button>
    </div>
    <ul v-else-if="found.length" class="tp-rows">
      <li v-for="item in found" :key="item.id">
        <button type="button" class="tp-row" @click="openId = item.id">
          <PhoneTrainingGear :name="gearOf(item)" />
          <span>
            <strong>{{ item.name }}</strong>
            <span class="lf-small">{{ line(item) }}</span>
          </span>
          <span class="tp-go" aria-hidden="true">›</span>
        </button>
      </li>
    </ul>
    <p v-else class="lf-text lf-center none">Nenhum exercício com esse nome.</p>

    <template #foot>
      <button type="button" class="lf-plain" @click="form = 'new'">+ Novo exercício</button>
    </template>

    <PhoneTrainingExercise
      v-if="open && !form"
      :exercise="open"
      :record="recordOf(records, open)"
      :busy="busy"
      @close="openId = ''"
      @edit="form = 'edit'"
      @remove="removeOpen"
    />
    <PhoneTrainingExerciseForm
      v-if="form"
      :exercise="form === 'edit' ? open : undefined"
      :busy="busy"
      :error="error"
      :save="save"
      @close="form = ''"
    />
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { Search } from 'lucide-vue-next';
import { askConfirm } from '~/composables/ui/useConfirm';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import type { Training } from '../composables/useTraining';
import type { TrainingGym } from '../composables/useTrainingSession';
import { findExercises, gearOf, MUSCLE_FILTERS, recordOf, recordView } from '../phoneTrainingPages';
import { MUSCLE_LABELS, type ExerciseItem } from '../training.types';
import PhoneTrainingExercise from './PhoneTrainingExercise.vue';
import PhoneTrainingExerciseForm from './PhoneTrainingExerciseForm.vue';
import PhoneTrainingGear from './PhoneTrainingGear.vue';
import PhoneTrainingMedal from './PhoneTrainingMedal.vue';
import './PhoneTrainingPages.css';

const props = defineProps<{ training: Training; gym: TrainingGym }>();
defineEmits<{ close: [] }>();
const { exercises, busy, error, seedCatalog, createExercise, updateExercise, deleteExercise } =
  props.training;
const { analytics } = props.gym;

const search = ref('');
const filter = ref('all');
const filters = computed(() => [
  { id: 'all', label: 'Todos', count: exercises.value.length },
  ...MUSCLE_FILTERS.map((item) => ({
    id: item.id,
    label: item.label,
    count: findExercises(exercises.value, '', item.id).length,
  })).filter((item) => item.count),
]);
const found = computed(() => findExercises(exercises.value, search.value, filter.value));

const records = computed(() => analytics.value?.exerciseRecords);
function line(item: ExerciseItem): string {
  const record = recordOf(records.value, item);
  const muscle = MUSCLE_LABELS[item.muscleGroup];
  return record ? `${muscle} · recorde de ${recordView(record).best}` : muscle;
}

const form = ref<'' | 'new' | 'edit'>('');
const openId = ref('');
const open = computed(() => exercises.value.find((item) => item.id === openId.value));

const save = (payload: Record<string, unknown>) =>
  form.value === 'edit' ? updateExercise(openId.value, payload) : createExercise(payload);

async function removeOpen() {
  const item = open.value;
  if (!item) return;
  const sure = await askConfirm({
    title: 'Remover do catálogo?',
    message: `"${item.name}" sai da lista. Os treinos já feitos com ele ficam.`,
    confirmText: 'Remover',
    danger: true,
  });
  if (sure && (await deleteExercise(item.id))) {
    openId.value = '';
    if (!filters.value.some((f) => f.id === filter.value)) filter.value = 'all';
  }
}
</script>

<style scoped>
.find {
  position: relative;
  display: block;
  color: #8a5f2c;
}

.find svg {
  position: absolute;
  top: 15px;
  left: 13px;
}

.find .lf-input {
  padding-left: 40px;
}

.filters {
  margin-top: 10px;
}

.none {
  padding: 26px 0;
}

.lf-blank .lf-go {
  flex: none;
  padding-inline: 26px;
}
</style>
