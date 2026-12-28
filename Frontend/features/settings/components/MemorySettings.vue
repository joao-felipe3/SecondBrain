<template>
  <!-- vale na hora, como a lista de computadores acima: não espera o "Salvar" -->
  <div v-if="view" ref="root" class="memory">
    <h3>Memória</h3>
    <p>
      A conversa de cada projeto passa a lembrar das <strong>tarefas que você concluiu</strong>, da sua
      <strong>Descarga</strong> e das <strong>notas</strong> (exceto as particulares), e mostra de onde
      tirou a resposta. Diário, humor, respostas pessoais e notas particulares ficam de fora.
    </p>

    <template v-if="view.enabled">
      <p role="status">
        <strong>Ligada.</strong> {{ countText(view) }}
        <template v-if="view.waiting"> {{ waitingText(view.waiting) }}</template>
      </p>
      <div class="memory-actions">
        <button type="button" :disabled="busy" @click="turn(false)">Desligar</button>
      </div>
    </template>
    <template v-else>
      <p>
        Ao ligar, esses textos vão para o Gemini, que os prepara para a busca. Se a sua chave do Gemini
        for do plano gratuito, o Google pode usar o que recebe para melhorar os produtos dele; no plano
        pago, não.
      </p>
      <p v-if="view.estimate" data-testid="memory-cost">{{ costText(view.estimate) }}</p>
      <div class="memory-actions">
        <button type="button" :disabled="busy" @click="turn(true)">Ligar a memória</button>
      </div>
      <p v-if="stored" role="status">
        Desligada, mas ainda guarda o que já tinha: {{ countText(view) }}
      </p>
    </template>

    <div v-if="stored" class="memory-actions">
      <template v-if="asking">
        <span>Apagar tudo? As tarefas, a Descarga e as notas continuam no app.</span>
        <button type="button" :disabled="busy" @click="erase">Apagar</button>
        <button type="button" @click="asking = false">Voltar</button>
      </template>
      <button v-else type="button" @click="asking = true">Apagar a memória</button>
    </div>
    <p v-if="error" class="memory-error" role="alert">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
// A memória do que a pessoa já fez (Fase 16, ADR-035): começa desligada e diz para onde os textos vão.
import { computed, nextTick, ref, watch } from 'vue';
import { apiErrorMessage, apiRequest } from '~/composables/api/http';
import { useSettingsDialog } from '~/composables/ui/useSettingsDialog';

interface MemoryStatus {
  enabled: boolean;
  tasks: number;
  dumps: number;
  notes?: number;
  waiting: number;
  estimate: { texts: number; usd: number } | null;
}

const props = defineProps<{ active: boolean }>();
const root = ref<HTMLElement | null>(null);
const { requestedPart } = useSettingsDialog();
const view = ref<MemoryStatus | null>(null);
const busy = ref(false);
const asking = ref(false);
const error = ref('');
const stored = computed(() =>
  Boolean(view.value && view.value.tasks + view.value.dumps + (view.value.notes ?? 0)),
);

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const countText = ({ tasks, dumps, notes = 0 }: MemoryStatus) =>
  `${plural(tasks, 'tarefa', 'tarefas')}, ${plural(dumps, 'anotação', 'anotações')} e ${plural(notes, 'nota', 'notas')}.`;
const waitingText = (n: number) =>
  `${plural(n, 'texto ainda está sendo preparado', 'textos ainda estão sendo preparados')}.`;
function costText({ texts, usd }: { texts: number; usd: number }) {
  if (!texts) return 'Ainda não há nada para preparar.';
  const cost = usd < 0.01 ? 'menos de US$ 0,01' : `cerca de US$ ${usd.toFixed(2).replace('.', ',')}`;
  return `Preparar o que você já tem (${plural(texts, 'texto', 'textos')}) custa ${cost}, uma vez só. Depois, cada texto novo e cada pergunta gastam muito menos que isso.`;
}

async function call(options: Parameters<typeof apiRequest>[1], failure: string) {
  busy.value = true;
  error.value = '';
  try {
    const data = await apiRequest<MemoryStatus>('/memory', options);
    if (typeof data?.enabled === 'boolean') view.value = data;
  } catch (cause) {
    error.value = apiErrorMessage(cause, failure);
  } finally {
    busy.value = false;
  }
}

const turn = (enabled: boolean) =>
  call({ method: 'PUT', body: { enabled } }, 'Não foi possível mudar agora. Tente de novo.');

async function erase() {
  await call({ method: 'DELETE' }, 'Não foi possível apagar agora. Tente de novo.');
  asking.value = false;
}

watch(
  () => props.active,
  async (active) => {
    asking.value = false;
    if (!active) return;
    await call(undefined, 'Não foi possível carregar a memória.');
    if (requestedPart.value !== 'memory') return;
    requestedPart.value = '';
    await nextTick();
    root.value?.scrollIntoView?.({ block: 'center' });
  },
  { immediate: true },
);
</script>

<style scoped>
.memory {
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
.memory-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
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
.memory-error {
  color: #ffb4a8;
  font-weight: 700;
}
</style>
