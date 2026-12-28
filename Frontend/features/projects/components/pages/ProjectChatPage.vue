<template>
  <!-- Conversa sobre o projeto: só conversa, nada é alterado por aqui -->
  <v-sheet class="page-container chat-spread" elevation="0" color="transparent" @click.stop>
    <v-sheet class="page chat-page" elevation="0" color="transparent" @click.stop>
      <h3 class="page-title">💬 Conversa sobre o projeto</h3>
      <p v-if="!projectId" class="chat-hint">Salve o projeto para conversar sobre ele.</p>

      <template v-else>
        <div ref="log" class="chat-log" aria-live="polite" data-testid="chat-log">
          <div v-if="!chat.messages.value.length && !chat.pending.value" class="chat-empty">
            <p>
              Pergunte o que quiser sobre este projeto. Eu leio o objetivo, a EAP, o ritmo, os riscos, os
              materiais enviados e as tarefas e os projetos ligados a ele.
            </p>
            <button
              v-for="example in EXAMPLES"
              :key="example"
              type="button"
              class="chat-example"
              data-testid="chat-example"
              @click="chat.draft.value = example"
            >
              {{ example }}
            </button>
          </div>

          <template v-for="(message, i) in chat.messages.value" :key="i">
            <p class="bubble bubble--you">{{ message.question }}</p>
            <article class="bubble bubble--advisor" data-testid="chat-answer">
              <ResearchText :text="message.answer" />
              <p v-if="message.basis.length" class="chat-tags">
                <span v-for="basis in message.basis" :key="basis">{{ BASIS_LABELS[basis] }}</span>
              </p>
              <p v-if="message.sources.length" class="chat-tags">
                <span v-for="(s, j) in message.sources" :key="j">{{ s.material }}, p.{{ s.page }}</span>
              </p>
              <ul v-if="message.linked?.length" class="chat-links" data-testid="chat-linked">
                <li v-for="(item, j) in message.linked" :key="j">{{ linkedText(item) }}</li>
              </ul>
              <ul v-if="message.memories?.length" class="chat-links" data-testid="chat-memories">
                <li v-for="(memory, j) in message.memories" :key="j">{{ memoryText(memory) }}</li>
              </ul>
              <ul v-if="webLinks(message.links).length" class="chat-links">
                <li v-for="link in webLinks(message.links)" :key="link.url">
                  <a :href="link.url" target="_blank" rel="noopener noreferrer">{{
                    link.title || link.url
                  }}</a>
                </li>
              </ul>
            </article>
          </template>

          <template v-if="chat.pending.value">
            <p class="bubble bubble--you">{{ chat.pending.value }}</p>
            <p class="bubble bubble--advisor" data-testid="chat-pending">Pensando…</p>
          </template>
        </div>

        <p v-if="chat.error.value" class="chat-error" data-testid="chat-error">
          {{ chat.error.value }}
        </p>
        <form class="chat-form" @submit.prevent="chat.send()">
          <textarea
            v-model="chat.draft.value"
            class="chat-input"
            rows="2"
            maxlength="1000"
            placeholder="Ex.: o que devo priorizar esta semana?"
            aria-label="Mensagem sobre o projeto"
            data-testid="chat-input"
            @keydown.enter.exact.prevent="chat.send()"
          />
          <button
            type="submit"
            class="chat-send"
            :disabled="!chat.canSend.value"
            data-testid="chat-send"
          >
            Enviar
          </button>
        </form>
        <div class="chat-footer">
          <label class="chat-web">
            <input
              v-model="chat.web.value"
              type="checkbox"
              :disabled="chat.webLeft.value === 0"
              data-testid="chat-web"
            />
            🌐 Pesquisar na web nesta pergunta
            <template v-if="chat.webLeft.value !== null">({{ chat.webLeft.value }} hoje)</template>
          </label>
          <span v-if="chat.memory.value" data-testid="chat-memory-on">🧠 Com a sua memória</span>
          <button
            v-else-if="chat.memory.value === false"
            type="button"
            class="chat-memory"
            title="Para a conversa lembrar das tarefas concluídas, da Descarga e das notas (exceto particulares)"
            data-testid="chat-memory-off"
            @click="openSettings('vigilia', 'memory')"
          >
            🧠 Ligar a memória
          </button>
          <span v-if="chat.left.value !== null" data-testid="chat-left">
            Restam {{ chat.left.value }} mensagens hoje. Cada uma gasta IA.
          </span>
        </div>
      </template>
    </v-sheet>
  </v-sheet>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import ResearchText from '~/features/projects/components/ResearchText.vue';
import { webLinks } from '~/features/projects/composables/usePlanResearch';
import {
  BASIS_LABELS,
  linkedText,
  memoryText,
  useProjectChat,
} from '~/features/projects/composables/useProjectChat';
import { openSettings, useSettingsDialog } from '~/composables/ui/useSettingsDialog';

const EXAMPLES = [
  'O que devo priorizar esta semana?',
  'Quanto tempo costuma levar para alcançar um objetivo assim?',
  'Onde este plano está mais frágil?',
];

const props = defineProps<{
  project: { _id?: string; id?: string } | null;
  editing?: boolean;
}>();

const projectId = computed(() => String(props.project?._id ?? props.project?.id ?? ''));
const chat = useProjectChat(() => projectId.value);
const log = ref<HTMLElement | null>(null);

watch(
  projectId,
  () => {
    chat.messages.value = [];
    chat.error.value = '';
    chat.load();
  },
  { immediate: true },
);

// a memória pode ter mudado nas configurações
watch(useSettingsDialog().active, (open) => {
  if (!open) void chat.load();
});

// a conversa sempre mostra o fim
watch(
  () => [chat.messages.value.length, chat.pending.value],
  async () => {
    await nextTick();
    if (log.value) log.value.scrollTop = log.value.scrollHeight;
  },
);
</script>

<style scoped>
.chat-spread {
  position: absolute;
  inset: 0;
  display: flex;
  padding: 0.5rem;
  height: auto;
  min-height: 0;
}
.chat-spread::before {
  display: none;
}
.page.chat-page {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  height: 100%;
  min-height: 0;
  padding: 0.6rem 0.8rem;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.9);
  border-radius: 8px;
  box-sizing: border-box;
  color: #4a3520;
}
/* o livro justifica o texto das páginas; aqui abriria buracos entre as palavras */
.page.chat-page :is(p, li, span, strong, button, label) {
  text-align: left !important;
}
.page-title {
  margin: 0 !important;
  font-size: 1.1rem;
}
.chat-log {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-right: 0.3rem;
}
.chat-log > * {
  flex-shrink: 0;
}
.chat-empty {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.4rem;
  font-size: 0.9rem;
}
.chat-example {
  padding: 0.25rem 0.7rem;
  border: 1px solid rgba(90, 52, 22, 0.35);
  border-radius: 999px;
  background: #fffaf0;
  font-size: 0.82rem;
}
.bubble {
  max-width: 85%;
  margin: 0;
  padding: 0.5rem 0.75rem;
  border-radius: 12px;
  font-size: 0.87rem;
  overflow-wrap: anywhere;
}
.bubble--you {
  align-self: flex-end;
  background: #5a3416;
  color: #fff3d6;
  white-space: pre-wrap;
}
.bubble--advisor {
  align-self: flex-start;
  border: 1px solid rgba(90, 52, 22, 0.22);
  background: #fffaf0;
}
.chat-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  margin: 0.4rem 0 0;
  font-size: 0.72rem;
}
.chat-tags span {
  padding: 0 0.4rem;
  border-radius: 4px;
  background: rgba(90, 52, 22, 0.14);
}
.chat-links {
  margin: 0.35rem 0 0;
  padding-left: 1.1rem;
  font-size: 0.78rem;
}
.chat-form {
  display: flex;
  gap: 0.5rem;
  align-items: flex-end;
}
.chat-input {
  flex: 1;
  min-width: 0;
  resize: none;
  padding: 0.4rem 0.6rem;
  border: 1px solid rgba(90, 52, 22, 0.4);
  border-radius: 8px;
  background: #fff;
  font: inherit;
  font-size: 0.87rem;
}
.chat-send {
  padding: 0.45rem 1rem;
  border-radius: 6px;
  background: #5a3416;
  color: #fff3d6;
  font-size: 0.85rem;
}
.chat-send:disabled {
  opacity: 0.5;
}
.chat-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.4rem;
  font-size: 0.76rem;
}
.chat-web {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}
.chat-memory {
  text-decoration: underline;
  cursor: pointer;
}
.chat-hint {
  margin: 0;
  font-size: 0.85rem;
}
.chat-error {
  margin: 0;
  font-size: 0.82rem;
  color: #9a2a1a;
}
</style>
