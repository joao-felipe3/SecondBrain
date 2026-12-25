<template>
  <div v-if="visible" class="kit-editor">
    <p class="kit-title">Kit da missão profunda (opcional)</p>
    <div v-for="(item, idx) in items" :key="idx" class="kit-row">
      <input
        type="checkbox"
        aria-label="Pronto"
        :checked="item.ready"
        @change="setReady(idx, ($event.target as HTMLInputElement).checked)"
      />
      <span class="kit-label">{{ item.label }}</span>
      <button type="button" class="kit-remove" aria-label="Remover item" @click="remove(idx)">✕</button>
    </div>
    <div v-if="items.length < 12" class="kit-add">
      <input
        v-model="draft"
        type="text"
        maxlength="60"
        placeholder="Ex.: fone, água, caderno"
        @keydown.enter.prevent="add"
      />
      <button type="button" class="kit-add-btn" :disabled="!draft.trim()" @click="add">Adicionar</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';

const props = defineProps<{
  modelValue?: Array<{ label: string; ready: boolean }>;
  visible: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: Array<{ label: string; ready: boolean }>];
}>();

const draft = ref('');
const items = computed(() => props.modelValue ?? []);

function add() {
  const label = draft.value.trim().slice(0, 60);
  if (!label || items.value.length >= 12) return;
  emit('update:modelValue', [...items.value, { label, ready: false }]);
  draft.value = '';
}

function setReady(idx: number, ready: boolean) {
  emit(
    'update:modelValue',
    items.value.map((item, i) => (i === idx ? { ...item, ready } : item)),
  );
}

function remove(idx: number) {
  emit(
    'update:modelValue',
    items.value.filter((_, i) => i !== idx),
  );
}
</script>

<style scoped>
.kit-editor {
  margin-top: 8px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px dashed rgba(201, 162, 82, 0.4);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.kit-title {
  margin: 0;
  font-size: 0.82rem;
  font-weight: 600;
}

.kit-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.84rem;
}

.kit-label {
  flex: 1;
}

.kit-remove,
.kit-add-btn {
  cursor: pointer;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 6px;
  padding: 2px 8px;
  background: transparent;
  color: inherit;
}

.kit-add {
  display: flex;
  gap: 6px;
}

.kit-add input {
  flex: 1;
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: transparent;
  color: inherit;
}
</style>
