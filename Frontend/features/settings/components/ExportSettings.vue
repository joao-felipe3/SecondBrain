<template>
  <div class="export">
    <h3>Exportar tudo</h3>
    <p>
      Baixa um arquivo com as suas tarefas, projetos, hábitos, anotações e o resto do que é seu. É texto
      aberto (JSON): abre em qualquer editor. Senhas, chaves e sessões ficam de fora.
    </p>
    <p>O arquivo não é protegido por senha: guarde num lugar só seu.</p>
    <div>
      <button type="button" :disabled="busy" @click="download">
        {{ busy ? 'Preparando…' : 'Exportar tudo' }}
      </button>
    </div>
    <p v-if="message" :class="{ 'export-error': failed }" :role="failed ? 'alert' : 'status'">
      {{ message }}
    </p>
  </div>
</template>

<script setup lang="ts">
// "Exportar tudo" (Fase 17B, item 7).
import { ref } from 'vue';
import { apiErrorMessage, apiRequest } from '~/composables/api/http';
import { todayKey } from '~/composables/utils/dayKeys';

const busy = ref(false);
const failed = ref(false);
const message = ref('');

async function download() {
  busy.value = true;
  failed.value = false;
  message.value = '';
  try {
    const file = await apiRequest<ArrayBuffer>('/data-export', { responseType: 'arrayBuffer' });
    const url = URL.createObjectURL(new Blob([file], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `second-brain-${todayKey()}.json`;
    link.click();
    // o navegador ainda lê o endereço por um instante depois do clique
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    message.value = `Pronto: ${link.download} foi para os seus downloads.`;
  } catch (cause) {
    failed.value = true;
    message.value = apiErrorMessage(cause, 'Não foi possível exportar agora. Tente de novo.');
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.export {
  display: grid;
  gap: 0.6rem;
  margin-top: 1.5rem;
}
h3 {
  margin: 0;
  font-size: 1.05rem;
}
p {
  margin: 0;
  color: var(--ink-soft);
  font-size: 0.85rem;
}
button {
  min-height: 32px;
  padding: 4px 10px;
  background: rgba(255, 252, 242, 0.85);
  border: 1.5px solid #6a4520;
  border-radius: 7px;
  color: #35190a;
  font-size: 0.8rem;
  font-weight: 700;
  cursor: pointer;
}
button:disabled {
  opacity: 0.55;
  cursor: default;
}
.export-error {
  color: #ffb4a8;
  font-weight: 700;
}
</style>
