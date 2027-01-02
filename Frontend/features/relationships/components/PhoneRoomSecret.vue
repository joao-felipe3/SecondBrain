<!-- Um campo de senha do Quarto, com o olho que mostra o que foi digitado. -->
<template>
  <div class="secret">
    <input
      :value="modelValue"
      :type="shown ? 'text' : 'password'"
      :placeholder="label"
      :aria-label="label"
      :autocomplete="fresh ? 'new-password' : 'current-password'"
      maxlength="128"
      autocapitalize="off"
      spellcheck="false"
      @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)"
    />
    <button
      type="button"
      :aria-label="shown ? 'Esconder a senha' : 'Mostrar a senha'"
      :aria-pressed="shown"
      @click="shown = !shown"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M2 12Q12 1 22 12Q12 23 2 12z" />
        <circle cx="12" cy="12" r="3.2" />
        <path v-if="shown" d="M4 20L20 4" />
      </svg>
    </button>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';

/** `fresh`: uma senha nova, e não a que já abre o diário */
defineProps<{ modelValue: string; label: string; fresh?: boolean }>();
defineEmits<{ 'update:modelValue': [value: string] }>();

const shown = ref(false);
</script>

<style scoped>
.secret {
  display: flex;
  align-items: center;
  min-height: 48px;
  border: 1.5px solid #b98a45;
  border-radius: 10px;
  background: #fff9ea;
  box-shadow: inset 0 1px 3px #46280a2e;
}

.secret:focus-within {
  outline: 2px solid #e5b65c;
}

.secret input {
  flex: 1;
  box-sizing: border-box;
  min-width: 0;
  min-height: 46px;
  padding: 0 4px 0 14px;
  border: 0;
  outline: 0;
  background: none;
  color: #3a2412;
  font: 500 1rem var(--font-guild-body);
}

.secret input::placeholder {
  color: #7a5c38;
  font-weight: 400;
}

.secret button {
  display: grid;
  flex: none;
  place-items: center;
  width: 46px;
  min-height: 46px;
}

.secret button:focus-visible {
  border-radius: 9px;
  outline: 3px solid #b0451f;
  outline-offset: -3px;
}

.secret svg {
  width: 22px;
  height: 22px;
  fill: none;
  stroke: #8a5f2c;
  stroke-width: 1.8;
  stroke-linecap: round;
}
</style>
