<template>
  <article class="profile-card">
    <h3>📅 Datas importantes com avisos escalonados (Item 15)</h3>
    <form class="review-form" @submit.prevent="submitDate">
      <div class="editor-grid">
        <label>
          <span>Ocasião *</span>
          <input
            v-model="dateForm.title"
            type="text"
            class="kitchen-input"
            required
            data-input="date-title"
            placeholder="Ex.: Aniversário dela / Aniversário de namoro"
          />
        </label>
        <label>
          <span>Data *</span>
          <input
            v-model="dateForm.exactDate"
            type="date"
            class="kitchen-input"
            data-input="date-value"
            required
          />
        </label>
        <label>
          <span>Avisos (dias antes, separados por vírgula)</span>
          <input
            v-model="dateForm.leadDaysText"
            type="text"
            class="kitchen-input"
            placeholder="21, 7, 1"
          />
        </label>
      </div>
      <label class="kitchen-checkbox">
        <input v-model="dateForm.recurringYearly" type="checkbox" data-toggle="date-recurring" />
        <span>Repete todo ano</span>
      </label>
      <button
        type="submit"
        class="kitchen-btn is-secondary is-sm"
        :disabled="busy"
        data-action="add-date"
      >
        + Salvar data
      </button>
    </form>

    <ul v-if="dates.length > 0" class="peri-workout-list">
      <li v-for="d in dates" :key="d.id" class="peri-workout-item">
        <div style="flex: 1 1 240px">
          <template v-if="editingDateId === d.id">
            <form class="review-form" @submit.prevent="saveDateEdit(d.id)">
              <div class="editor-grid">
                <input
                  v-model="dateEditForm.title"
                  type="text"
                  class="kitchen-input"
                  required
                  :data-edit-date-title="d.id"
                />
                <input v-model="dateEditForm.exactDate" type="date" class="kitchen-input" required />
                <input
                  v-model="dateEditForm.leadDaysText"
                  type="text"
                  class="kitchen-input"
                  placeholder="21, 7, 1"
                />
              </div>
              <label class="kitchen-checkbox">
                <input v-model="dateEditForm.recurringYearly" type="checkbox" />
                <span>Repete todo ano</span>
              </label>
              <div class="slot-quick-actions">
                <button
                  type="submit"
                  class="kitchen-btn is-primary is-xs"
                  :disabled="busy"
                  :data-save-date-edit="d.id"
                >
                  Salvar data
                </button>
                <button type="button" class="kitchen-btn is-ghost is-xs" @click="editingDateId = null">
                  Cancelar
                </button>
              </div>
            </form>
          </template>
          <template v-else>
            <strong>{{ d.title }}</strong> · {{ formatShortDate(d.schedule.nextOccurrence) }}
            <span class="kitchen-muted">
              (em {{ d.schedule.daysUntil }} dias{{ d.recurringYearly ? ' · anual' : ' · data única' }})
            </span>
            <p class="kitchen-muted">
              Avisos discretos:
              {{
                d.schedule.alertDates.map((a) => `${a.label} (${formatShortDate(a.date)})`).join(' · ')
              }}
            </p>
          </template>
        </div>
        <div v-if="editingDateId !== d.id" class="slot-quick-actions">
          <button
            type="button"
            class="kitchen-btn is-ghost is-xs"
            :disabled="busy"
            :data-edit-date="d.id"
            @click="startDateEdit(d)"
          >
            Editar
          </button>
          <button
            type="button"
            class="kitchen-btn is-ghost is-xs"
            :disabled="busy"
            @click="emit('delete-date', d.id)"
          >
            Remover
          </button>
        </div>
      </li>
    </ul>
  </article>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue';
import { formatShortDate } from '~/features/home/kitchen.types';
import type { ImportantDateView } from '../care-gifts.types';
import { useAfterSave } from '../composables/useAfterSave';

const props = defineProps<{
  personId: string;
  dates: ImportantDateView[];
  busy: boolean;
}>();

const emit = defineEmits<{
  'create-date': [payload: Record<string, unknown>];
  'update-date': [id: string, payload: Record<string, unknown>];
  'delete-date': [id: string];
}>();

const afterSave = useAfterSave();
const dateForm = reactive({ title: '', exactDate: '', leadDaysText: '21, 7, 1', recurringYearly: true });
const editingDateId = ref<string | null>(null);
const dateEditForm = reactive({
  title: '',
  exactDate: '',
  leadDaysText: '21, 7, 1',
  recurringYearly: true,
});

function parseLeadDays(raw: string): number[] {
  const parsed = raw
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n >= 0);
  return parsed.length ? parsed : [21, 7, 1];
}

function submitDate() {
  if (!dateForm.title.trim() || !dateForm.exactDate) return;
  emit('create-date', {
    personId: props.personId,
    title: dateForm.title.trim(),
    exactDate: dateForm.exactDate,
    recurringYearly: dateForm.recurringYearly,
    leadDays: parseLeadDays(dateForm.leadDaysText),
  });
  afterSave(() => {
    dateForm.title = '';
    dateForm.exactDate = '';
  });
}

function startDateEdit(d: ImportantDateView) {
  editingDateId.value = d.id;
  dateEditForm.title = d.title;
  dateEditForm.exactDate = d.exactDate ?? d.schedule.nextOccurrence;
  dateEditForm.leadDaysText = d.leadDays.join(', ');
  dateEditForm.recurringYearly = d.recurringYearly;
}

function saveDateEdit(id: string) {
  if (!dateEditForm.title.trim() || !dateEditForm.exactDate) return;
  emit('update-date', id, {
    title: dateEditForm.title.trim(),
    exactDate: dateEditForm.exactDate,
    recurringYearly: dateEditForm.recurringYearly,
    leadDays: parseLeadDays(dateEditForm.leadDaysText),
  });
  afterSave(() => {
    editingDateId.value = null;
  });
}
</script>
