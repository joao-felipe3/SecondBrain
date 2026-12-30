<template>
  <section class="academy-section academy-chat-section" aria-labelledby="tutor-chat-heading">
    <div class="academy-section-head">
      <div>
        <h3 id="tutor-chat-heading">Chat com {{ track.tutor.name }}</h3>
        <p class="academy-section-sub">
          Tire dúvidas de teoria, sintaxe ou exemplos no contexto desta trilha.
        </p>
      </div>

      <div class="academy-inline-row">
        <select v-model="chatModuleId" class="academy-status-select" aria-label="Contexto da conversa">
          <option value="">Trilha inteira</option>
          <option v-for="(mod, idx) in track.modules" :key="mod.id" :value="mod.id">
            Módulo {{ idx + 1 }}: {{ mod.title }}
          </option>
        </select>

        <button
          v-if="messages.length"
          type="button"
          class="academy-btn ghost"
          :disabled="saving || chatSending"
          @click="$emit('clear')"
        >
          Limpar conversa
        </button>
      </div>
    </div>

    <div class="academy-chat-thread" aria-live="polite">
      <p v-if="chatLoading" class="academy-empty-inline" role="status">Carregando conversa…</p>

      <div v-else-if="!messages.length" class="academy-chat-empty">
        <p>
          Pergunte qualquer coisa sobre <strong>{{ track.topic }}</strong
          >. O tutor responde no tom <strong>{{ TUTOR_TONE_LABELS[track.tutor.tone] }}</strong
          >.
        </p>
        <div class="academy-suggestion-row">
          <button
            v-for="starter in starterPrompts"
            :key="starter"
            type="button"
            class="academy-chip"
            :disabled="chatSending"
            @click="sendQuestion(starter)"
          >
            {{ starter }}
          </button>
        </div>
      </div>

      <article
        v-for="msg in messages"
        :key="msg.id"
        class="academy-chat-bubble"
        :class="msg.role === 'user' ? 'is-user' : 'is-tutor'"
      >
        <header class="academy-chat-meta">
          <strong>{{ msg.role === 'user' ? 'Você' : track.tutor.name }}</strong>
          <span v-if="msg.role === 'tutor' && !msg.usedAi" class="academy-badge is-local">
            Modo local
          </span>
          <span v-for="b in msg.basis" :key="b" class="academy-badge">
            {{ CHAT_BASIS_LABELS[b] ?? b }}
          </span>
        </header>

        <div class="academy-chat-content">{{ msg.content }}</div>

        <ul v-if="msg.links.length" class="academy-source-links">
          <li v-for="link in msg.links" :key="link.url">
            <a :href="link.url" target="_blank" rel="noopener noreferrer">{{ link.title }} ↗</a>
          </li>
        </ul>

        <div v-if="msg.followUpSuggestions.length" class="academy-suggestion-row">
          <button
            v-for="follow in msg.followUpSuggestions"
            :key="follow"
            type="button"
            class="academy-chip"
            :disabled="chatSending"
            @click="sendQuestion(follow)"
          >
            {{ follow }}
          </button>
        </div>
      </article>
    </div>

    <form class="academy-chat-composer" @submit.prevent="submitQuestion">
      <textarea
        v-model="draft"
        rows="2"
        maxlength="1500"
        placeholder="Digite sua dúvida para o tutor…"
        :disabled="chatSending"
      />
      <div class="academy-chat-composer-bar">
        <label
          class="academy-check academy-web-toggle"
          :class="{ 'is-disabled': !webAllowed }"
          :title="
            webAllowed
              ? 'Consultar a web antes de responder'
              : 'Ative Pesquisa Web em Tutor e privacidade para habilitar'
          "
        >
          <input v-model="useWeb" type="checkbox" :disabled="!webAllowed || chatSending" />
          <span><strong>Pesquisar na web</strong></span>
        </label>

        <button type="submit" class="academy-btn primary" :disabled="chatSending || !draft.trim()">
          {{ chatSending ? 'Tutor pensando…' : 'Enviar pergunta' }}
        </button>
      </div>
    </form>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  CHAT_BASIS_LABELS,
  TUTOR_TONE_LABELS,
  type StudyModule,
  type StudyTrack,
  type TutorMessage,
} from '../academy.types';

const props = defineProps<{
  track: StudyTrack;
  selectedModule: StudyModule | null;
  messages: TutorMessage[];
  chatLoading: boolean;
  chatSending: boolean;
  saving: boolean;
}>();

const emit = defineEmits<{
  ask: [payload: { question: string; moduleId: string | null; useWeb: boolean }];
  clear: [];
}>();

const chatModuleId = ref(props.selectedModule?.id ?? '');
const draft = ref('');
const useWeb = ref(false);

const webAllowed = computed(() => props.track.privacy.allowAi && props.track.privacy.allowWebResearch);

watch(
  () => props.selectedModule?.id,
  (nextId) => {
    if (nextId && !chatModuleId.value) chatModuleId.value = nextId;
  },
);

watch(webAllowed, (allowed) => {
  if (!allowed) useWeb.value = false;
});

const starterPrompts = computed(() => [
  `Por onde devo começar em ${props.track.topic}?`,
  'Qual erro mais comum trava quem estuda este tema?',
  'Pode me propor um exemplo prático bem curto?',
]);

function sendQuestion(text: string) {
  const clean = text.trim();
  if (!clean) return;
  emit('ask', {
    question: clean,
    moduleId: chatModuleId.value || null,
    useWeb: webAllowed.value && useWeb.value,
  });
}

function submitQuestion() {
  if (!draft.value.trim()) return;
  const text = draft.value;
  draft.value = '';
  sendQuestion(text);
}
</script>
