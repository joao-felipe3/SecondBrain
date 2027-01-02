<!--
  A folha dos formulários e dos detalhes do Quarto: o erro no alto e os botões no pé. Com `dirty`, sair sem guardar pergunta
  antes. Sem `save`, ela só mostra.
-->
<template>
  <PhoneAcademyBottom :title="title" close-text="" @close="leave">
    <form class="rp-sheet" @submit.prevent="ready && !busy && $emit('save')">
      <p v-if="error" class="lf-notice is-error" role="alert">{{ error }}</p>
      <slot />
      <div class="lf-row">
        <button type="button" class="lf-plain" :class="{ 'is-wide': !save && !remove }" @click="leave">
          {{ save ? 'Cancelar' : 'Fechar' }}
        </button>
        <button
          v-if="remove"
          type="button"
          class="lf-plain is-danger"
          :class="{ 'is-wide': !save }"
          :disabled="busy"
          @click="askRemove"
        >
          {{ save ? 'Apagar' : remove }}
        </button>
        <button v-if="save" type="submit" class="lf-go" :disabled="busy || !ready">{{ save }}</button>
      </div>
    </form>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { askConfirm } from '~/composables/ui/useConfirm';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';

const props = withDefaults(
  defineProps<{
    vault: ReturnType<typeof useRelationshipsVault>;
    title: string;
    /** o texto do botão que guarda */
    save?: string;
    ready?: boolean;
    /** o texto do botão que apaga, também usado na pergunta */
    remove?: string;
    dirty?: boolean;
  }>(),
  { save: '', ready: true, remove: '', dirty: false },
);
const emit = defineEmits<{ close: []; save: []; remove: [] }>();

const { error, busy } = props.vault;
// o erro de outra folha não entra nesta
error.value = null;

async function leave() {
  const sure =
    !props.dirty ||
    (await askConfirm({
      title: 'Sair sem guardar?',
      message: 'O que você escreveu aqui se perde.',
      confirmText: 'Sair',
      cancelText: 'Continuar',
      danger: true,
    }));
  if (sure) emit('close');
}
async function askRemove() {
  const sure = await askConfirm({
    title: `${props.remove}?`,
    message: 'Não dá para desfazer.',
    confirmText: props.remove,
    danger: true,
  });
  if (sure) emit('remove');
}
</script>
