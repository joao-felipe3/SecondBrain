<!-- "Comi outra coisa": escreve o que foi e quanto, sem mexer no que estava planejado. -->
<template>
  <PhoneAcademyBottom title="O que você comeu?" close-text="Cancelar" @close="$emit('close')">
    <p v-if="error" class="lf-notice is-error" role="alert">{{ error }}</p>
    <textarea
      v-model="text"
      class="lf-input"
      maxlength="140"
      aria-label="O que você comeu"
      placeholder="Ex.: 2 ovos e 1 pão francês"
    />
    <p class="lf-small">Do jeito que você falaria. Dá para acertar os detalhes depois, em O que comi.</p>
    <div class="lf-row">
      <button
        type="button"
        class="lf-go"
        :disabled="busy || !text.trim()"
        @click="$emit('save', text.trim())"
      >
        Registrar {{ label.toLowerCase() }}
      </button>
    </div>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';

defineProps<{ label: string; error: string | null; busy: boolean }>();
defineEmits<{ close: []; save: [title: string] }>();

const text = ref('');
</script>
