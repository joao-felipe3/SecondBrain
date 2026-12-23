<template>
  <button v-if="visible" type="button" :disabled="busy" @click="leave">
    {{ busy ? 'Saindo…' : 'Sair do app' }}
  </button>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { apiErrorMessage } from '~/composables/api/http';
import { notify } from '~/composables/ui/useNotice';
import { useSession } from '~/composables/useSession';

// sem exigência de sessão (uso no computador), não há do que sair
const visible = ref(false);
const busy = ref(false);
const { status, logout } = useSession();

async function leave() {
  busy.value = true;
  try {
    await logout();
  } catch (cause) {
    busy.value = false;
    notify(apiErrorMessage(cause, 'Não foi possível sair. Tente de novo.'), 'error');
  }
}

onMounted(async () => {
  const current = await status().catch(() => null);
  visible.value = Boolean(current?.required && current.authenticated);
});
</script>
