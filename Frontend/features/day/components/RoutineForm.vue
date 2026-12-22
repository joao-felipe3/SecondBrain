<template>
  <form class="rf" @submit.prevent="$emit('save')">
    <label class="field grow">
      <span>Nome</span>
      <input v-model="form.name" type="text" maxlength="80" placeholder="Ex.: Aula de inglês" required />
    </label>
    <label class="field">
      <span>Tipo</span>
      <select v-model="form.kind">
        <option v-for="kind in KIND_OPTIONS" :key="kind.id" :value="kind.id">{{ kind.label }}</option>
      </select>
    </label>
    <label class="field">
      <span>Início</span>
      <input v-model="form.start" type="time" required />
    </label>
    <label class="field">
      <span>Duração (min)</span>
      <input v-model.number="form.duration" type="number" min="5" max="1440" step="5" required />
    </label>
    <label class="field" title="Quanto este bloco tira da Energia do dia. Vazio: não conta.">
      <span>Energia (0 a 100)</span>
      <input v-model.number="form.energyCost" type="number" min="0" max="100" placeholder="opcional" />
    </label>

    <fieldset class="days">
      <legend>Dias da semana</legend>
      <button
        v-for="d in WEEKDAYS"
        :key="d.id"
        type="button"
        class="day"
        :class="{ on: form.days.includes(d.id) }"
        :aria-pressed="form.days.includes(d.id)"
        :title="d.long"
        @click="toggle(d.id)"
      >
        {{ d.short }}
      </button>
    </fieldset>

    <label class="check">
      <input v-model="form.isAnchor" type="checkbox" />
      <span>Âncora: um marco do dia (refeição, chegar em casa) que destrava tarefas presas a ele</span>
    </label>

    <div class="buttons">
      <button type="submit" class="btn main" :disabled="busy">Salvar</button>
      <button type="button" class="link" @click="$emit('cancel')">Cancelar</button>
    </div>
  </form>
</template>

<script setup lang="ts">
import { KIND_OPTIONS, WEEKDAYS, type RoutineForm } from '~/composables/utils/routineEditor';

defineProps<{ busy: boolean }>();
defineEmits<{ (e: 'save'): void; (e: 'cancel'): void }>();
const form = defineModel<RoutineForm>('form', { required: true });

function toggle(day: number) {
  form.value.days = form.value.days.includes(day)
    ? form.value.days.filter((d) => d !== day)
    : [...form.value.days, day];
}
</script>

<style scoped>
.rf {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: flex-end;
  padding: 8px;
  border: 1px dashed rgba(74, 42, 12, 0.5);
  border-radius: 8px;
  background: rgba(255, 250, 232, 0.5);
}
.field {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 0.8rem;
  color: #6a4520;
}
.field.grow {
  flex: 1 1 220px;
}
input[type='text'],
input[type='time'],
input[type='number'],
select {
  padding: 5px 8px;
  border: 1px solid rgba(74, 42, 12, 0.5);
  border-radius: 6px;
  background: rgba(255, 250, 232, 0.85);
  color: #35190a;
  font: inherit;
  font-size: 0.95rem;
}
input[type='number'] {
  width: 96px;
}
.days {
  display: flex;
  flex: 1 1 100%;
  flex-wrap: wrap;
  gap: 4px;
  margin: 0;
  padding: 0;
  border: 0;
}
.days legend {
  margin-bottom: 2px;
  padding: 0;
  font-size: 0.8rem;
  color: #6a4520;
}
.day {
  padding: 3px 10px;
  border: 1px solid rgba(74, 42, 12, 0.5);
  border-radius: 999px;
  background: rgba(255, 244, 214, 0.6);
  color: inherit;
  font: inherit;
  font-size: 0.85rem;
  cursor: pointer;
}
.day.on {
  border-color: #6b3a10;
  background: #d9a959;
  font-weight: 700;
}
.check {
  display: flex;
  flex: 1 1 100%;
  align-items: flex-start;
  gap: 6px;
  font-size: 0.9rem;
}
.buttons {
  display: flex;
  flex: 1 1 100%;
  align-items: center;
  gap: 12px;
}
.btn {
  padding: 5px 16px;
  border: 1px solid #6a4520;
  border-radius: 8px;
  background: #d9a959;
  color: #35190a;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.btn:disabled {
  opacity: 0.5;
}
.link {
  border: 0;
  background: none;
  color: #6a3a10;
  font: inherit;
  font-size: 0.9rem;
  text-decoration: underline;
  cursor: pointer;
}
</style>
