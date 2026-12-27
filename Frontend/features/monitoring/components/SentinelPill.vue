<template>
  <aside
    v-if="isEnabled"
    class="sentinel-pill"
    :class="{ 'is-paused': isPaused, 'is-due': promptDue, 'is-open': isFormOpen }"
    aria-label="Sentinela de monitoramento"
  >
    <div class="sentinel-bar">
      <button
        type="button"
        class="sentinel-status-btn"
        :title="isPaused ? 'Vigília pausada — captura desativada' : 'Registrar contexto atual'"
        @click="expanded = !expanded"
      >
        <component
          :is="statusIcon"
          :size="15"
          :stroke-width="2"
          aria-hidden="true"
          class="sentinel-icon"
        />
        <span>{{ statusLabel }}</span>
      </button>

      <button
        type="button"
        class="sentinel-pause-btn"
        :class="{ 'is-resume': isPaused }"
        :aria-label="isPaused ? 'Retomar monitoramento' : 'Pausar monitoramento'"
        @click="onTogglePause"
      >
        {{ isPaused ? 'Retomar' : 'Pausar' }}
      </button>
    </div>

    <form v-if="isFormOpen" class="sentinel-form" @submit.prevent="onSubmit">
      <p class="sentinel-hint">
        Em que você está agora? URLs, e-mails e tokens são removidos antes de salvar.
      </p>
      <input
        v-model="contextText"
        type="text"
        class="sentinel-input"
        maxlength="140"
        placeholder="Ex.: revisando testes no VS Code"
        aria-label="Contexto atual"
      />
      <input
        v-model="appOrSite"
        type="text"
        class="sentinel-input"
        maxlength="60"
        placeholder="App ou domínio opcional (ex.: vscode, github.com)"
        aria-label="App ou site opcional"
      />
      <p v-if="feedback" class="sentinel-feedback">{{ feedback }}</p>
      <div class="sentinel-actions">
        <button type="button" class="sentinel-btn-ghost" @click="onDismiss">Agora não</button>
        <button type="submit" class="sentinel-btn-main" :disabled="busy || !contextText.trim()">
          {{ busy ? 'Salvando…' : 'Registrar' }}
        </button>
      </div>
      <EmaQuickPrompt />
    </form>
  </aside>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { Eye, Pause, Sparkles } from 'lucide-vue-next';
import EmaQuickPrompt from '~/features/monitoring/components/EmaQuickPrompt.vue';
import { useMonitoring } from '~/composables/useMonitoring';

const {
  isEnabled,
  isPaused,
  promptDue,
  busy,
  checkPromptDue,
  dismissPrompt,
  submitSignal,
  togglePause,
} = useMonitoring();

const expanded = ref(false);
const contextText = ref('');
const appOrSite = ref('');
const feedback = ref('');
let timer: ReturnType<typeof setInterval> | null = null;

const isFormOpen = computed(() => !isPaused.value && (expanded.value || promptDue.value));
const statusIcon = computed(() => {
  if (isPaused.value) return Pause;
  if (promptDue.value) return Sparkles;
  return Eye;
});
const statusLabel = computed(() => {
  if (isPaused.value) return 'Vigília pausada';
  if (promptDue.value) return 'Em que você está?';
  return 'Vigília ativa';
});

async function onTogglePause() {
  await togglePause();
}

function onDismiss() {
  expanded.value = false;
  feedback.value = '';
  dismissPrompt();
}

async function onSubmit() {
  feedback.value = '';
  const res = await submitSignal({ text: contextText.value, appOrSite: appOrSite.value });
  if (!res) return;
  if (!res.recorded && res.reason === 'denylisted') {
    feedback.value = 'Descartado pela sua regra de privacidade (Denylist).';
    contextText.value = '';
    appOrSite.value = '';
    return;
  }
  contextText.value = '';
  appOrSite.value = '';
  expanded.value = false;
}

onMounted(() => {
  timer = setInterval(() => {
    void checkPromptDue();
  }, 60_000);
});

onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});
</script>

<style scoped>
.sentinel-pill {
  position: fixed;
  /* ao lado do botão do foco (canto inferior esquerdo), não por cima dele */
  left: 126px;
  bottom: 14px;
  min-height: 42px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  z-index: 950;
  background: linear-gradient(180deg, rgba(58, 35, 21, 0.96) 0%, rgba(30, 18, 10, 0.96) 100%);
  color: #f6e7c8;
  border: 1.5px solid rgba(204, 156, 84, 0.55);
  border-radius: 12px;
  padding: 6px 12px;
  max-width: min(310px, calc(100vw - 150px));
  font: 500 0.78rem/1.25 var(--font-guild-body);
  box-shadow:
    inset 0 1px 0 rgba(255, 228, 176, 0.16),
    0 8px 24px rgba(0, 0, 0, 0.48);
}
.sentinel-pill.is-paused {
  border-style: dashed;
  border-color: rgba(148, 163, 184, 0.48);
  background: rgba(24, 19, 17, 0.9);
  color: #cbd5e1;
}
.sentinel-pill.is-due {
  border-color: #f2c97d;
  box-shadow:
    inset 0 1px 0 rgba(255, 232, 185, 0.24),
    0 0 18px rgba(242, 201, 125, 0.25),
    0 10px 28px rgba(0, 0, 0, 0.56);
}
.sentinel-bar {
  display: flex;
  align-items: center;
  gap: 10px;
}
.sentinel-status-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: inherit;
  font-weight: 600;
}
.sentinel-icon {
  flex: none;
  color: #f2c97d;
}
.sentinel-pill.is-paused .sentinel-icon {
  color: #94a3b8;
}
.sentinel-pause-btn {
  margin-left: auto;
  padding: 4px 10px;
  border-radius: 7px;
  border: 1px solid rgba(204, 156, 84, 0.45);
  background: rgba(255, 232, 185, 0.08);
  color: #f3e2be;
  font-size: 0.74rem;
  font-weight: 600;
}
.sentinel-pause-btn.is-resume {
  border-color: rgba(74, 222, 128, 0.65);
  background: rgba(34, 197, 94, 0.2);
  color: #dcfce7;
  font-weight: 600;
}
.sentinel-paused-note {
  margin: 6px 0 0;
  font-size: 0.7rem;
  opacity: 0.82;
}
.sentinel-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
}
.sentinel-hint,
.sentinel-feedback {
  margin: 0;
  color: #e4cfa8;
  font-size: 0.74rem;
  line-height: 1.35;
}
.sentinel-input {
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid rgba(204, 156, 84, 0.42);
  background: rgba(16, 9, 5, 0.55);
  color: #f8ecd4;
}
.sentinel-input::placeholder {
  color: rgba(228, 207, 168, 0.58);
}
.sentinel-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.sentinel-btn-ghost {
  padding: 5px 10px;
  border-radius: 7px;
  color: #dcc6a0;
  font-size: 0.76rem;
}
.sentinel-btn-main {
  padding: 6px 12px;
  border-radius: 8px;
  background: linear-gradient(180deg, #a83220 0%, #6e1a10 100%);
  border: 1px solid #c9964c;
  color: #fff0d4;
  font-weight: 600;
  font-size: 0.76rem;
}
.sentinel-btn-main:disabled {
  opacity: 0.55;
}

/* celular: quando ociosa/pausada, não flutua por cima do conteúdo — o acesso já fica no Saguão e no menu Mais */
html.is-phone .sentinel-pill:not(.is-open) {
  display: none;
}

/* celular: aberta por pergunta ou pedido manual, entra como cartão ancorado de largura cheia acima da barra */
html.is-phone .sentinel-pill.is-open {
  right: 14px;
  bottom: calc(var(--phone-bar) + 12px);
  left: 14px;
  width: auto;
  max-width: 720px;
  margin: 0 auto;
  padding: 12px 14px;
  border-radius: 14px;
}

/* sala com botões fixos no rodapé (mural, Meu dia, biblioteca): sobe para não cobrir o botão */
html.is-phone:has(.phone-room.has-dock) .sentinel-pill.is-open {
  bottom: calc(var(--phone-bar) + 74px);
}

html.is-phone .sentinel-status-btn,
html.is-phone .sentinel-pause-btn,
html.is-phone .sentinel-btn-ghost,
html.is-phone .sentinel-btn-main,
html.is-phone .sentinel-input {
  min-height: 44px;
}

html.is-phone .sentinel-input {
  font-size: 1rem;
}
</style>
