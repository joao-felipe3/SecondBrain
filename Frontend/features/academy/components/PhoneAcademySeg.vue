<!-- Uma escolha entre poucas opções lado a lado: o nível do resumo, a situação do módulo, as partes da página. -->
<template>
  <div class="seg" role="group" :aria-label="label">
    <button
      v-for="item in options"
      :key="item.id"
      type="button"
      :aria-pressed="modelValue === item.id"
      :aria-label="item.done ? `${item.label}, já escrito` : undefined"
      :disabled="disabled"
      @click="modelValue !== item.id && $emit('update:modelValue', item.id)"
    >
      {{ item.label }}<em v-if="item.count != null">{{ item.count }}</em>
      <i v-if="item.done" aria-hidden="true">✓</i>
    </button>
  </div>
</template>

<script setup lang="ts" generic="T extends string">
defineProps<{
  modelValue: T;
  options: ReadonlyArray<{ id: T; label: string; count?: number; done?: boolean }>;
  label: string;
  disabled?: boolean;
}>();
defineEmits<{ 'update:modelValue': [value: T] }>();
</script>

<style scoped>
.seg {
  display: grid;
  flex: none;
  grid-auto-columns: 1fr;
  grid-auto-flow: column;
  overflow: hidden;
  border: 1.25px solid #a67e48;
  border-radius: 10px;
  background: #f3e0b6;
}

.seg button {
  position: relative;
  min-height: 44px;
  padding: 0 4px;
  color: #6b3a12;
  font: 600 0.79rem var(--font-guild-body);
}

.seg button + button {
  border-left: 1.25px solid #a67e48;
}

.seg button[aria-pressed='true'] {
  background: linear-gradient(#9a3524, #6d2014);
  box-shadow: inset 0 0 0 2px #e5b65c66;
  color: #fdeec6;
}

.seg em {
  margin-left: 6px;
  padding: 1px 7px;
  border-radius: 9px;
  background: #0002;
  font-size: 0.72rem;
  font-style: normal;
}

.seg [aria-pressed='true'] em {
  background: #ffe2a02e;
}

.seg i {
  position: absolute;
  top: 3px;
  right: 6px;
  color: #2f7a4b;
  font: normal 700 0.7rem/1 var(--font-guild-body);
}

.seg [aria-pressed='true'] i {
  color: #ffe2a0;
}
</style>
