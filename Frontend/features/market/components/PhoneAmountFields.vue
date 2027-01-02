<!-- Quanto e em que medida: dois campos lado a lado. -->
<template>
  <div class="tp-pair">
    <label class="lf-field">
      Quantidade
      <input
        class="lf-input"
        inputmode="decimal"
        maxlength="9"
        autocomplete="off"
        :value="quantity"
        @focus="($event.target as HTMLInputElement).select()"
        @input="$emit('update:quantity', ($event.target as HTMLInputElement).value)"
      />
    </label>
    <label class="lf-field">
      Medida
      <input
        class="lf-input"
        maxlength="32"
        autocomplete="off"
        placeholder="un, kg, pacote"
        :value="unit"
        @focus="($event.target as HTMLInputElement).select()"
        @input="$emit('update:unit', ($event.target as HTMLInputElement).value)"
      />
    </label>
  </div>
</template>

<script setup lang="ts">
import '~/features/training/components/PhoneTrainingPages.css';

defineProps<{ quantity: string; unit: string }>();
defineEmits<{ 'update:quantity': [value: string]; 'update:unit': [value: string] }>();
</script>
