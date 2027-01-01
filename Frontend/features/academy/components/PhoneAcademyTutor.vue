<!-- A conversa com o tutor no celular: os balões rolam e o campo de escrever fica sempre à mão. -->
<template>
  <PhoneAcademyPage ref="page" :title="track.tutor.name" :sub="sub" art="sage" @close="$emit('close')">
    <template #top>
      <div class="lf-pick">
        <label>
          <span class="lf-small">Falando de</span>
          <strong>{{ about }}</strong
          ><span aria-hidden="true">▾</span>
          <select v-model="moduleId" aria-label="Assunto da conversa">
            <option value="">Trilha inteira</option>
            <option v-for="(mod, i) in track.modules" :key="mod.id" :value="mod.id">
              {{ i + 1 }}. {{ mod.title }}
            </option>
          </select>
        </label>
        <button
          v-if="messages.length"
          type="button"
          class="lf-icon"
          aria-label="Limpar a conversa"
          :disabled="saving || chatSending"
          @click="clear"
        >
          <Trash2 :size="18" />
        </button>
      </div>
    </template>

    <div class="thread" aria-live="polite">
      <p v-if="chatLoading && !messages.length" class="lf-small lf-center" role="status">
        Abrindo a conversa…
      </p>
      <template v-else-if="!messages.length && !chatSending">
        <div class="lf-blank">
          <PhoneAcademyMedal name="sage" />
          <p>
            <strong>Pergunte o que quiser</strong>
            {{ track.tutor.name }} responde sobre {{ track.topic }} sem sair do assunto da trilha.
          </p>
        </div>
        <div class="chips">
          <button v-for="text in starters" :key="text" type="button" @click="ask(text)">
            {{ text }}
          </button>
        </div>
      </template>

      <template v-for="(msg, i) in messages" :key="msg.id">
        <p v-if="msg.role === 'user'" class="bubble is-mine">{{ msg.content }}</p>
        <div v-else class="answer">
          <PhoneAcademyMedal name="sage" />
          <div class="bubble">
            {{ msg.content }}
            <ul v-if="msg.links.length" class="links">
              <li v-for="link in msg.links" :key="link.url">
                <a :href="link.url" target="_blank" rel="noopener noreferrer">{{ link.title }} ↗</a>
              </li>
            </ul>
            <span class="lf-small source">{{ sourceOf(msg) }}</span>
          </div>
        </div>
        <div
          v-if="i === messages.length - 1 && !chatSending && msg.followUpSuggestions.length"
          class="chips is-follow"
        >
          <button v-for="text in msg.followUpSuggestions" :key="text" type="button" @click="ask(text)">
            {{ text }}
          </button>
        </div>
      </template>

      <template v-if="chatSending">
        <p v-if="pending" class="bubble is-mine">{{ pending }}</p>
        <div class="answer" role="status">
          <PhoneAcademyMedal name="sage" />
          <p class="bubble is-thinking">Pensando<i>.</i><i>.</i><i>.</i></p>
        </div>
      </template>
    </div>

    <template #foot>
      <form class="compose" @submit.prevent="askDraft">
        <button
          type="button"
          class="web"
          :class="{ 'is-on': useWeb }"
          :aria-pressed="useWeb"
          :aria-label="
            webAllowed ? 'Buscar na web antes de responder' : 'Busca na web desligada na trilha'
          "
          :disabled="!webAllowed || chatSending"
          @click="useWeb = !useWeb"
        >
          <Globe :size="22" />
        </button>
        <textarea
          v-model="draft"
          class="lf-input"
          rows="1"
          maxlength="1500"
          aria-label="A sua dúvida"
          :placeholder="useWeb ? 'Pergunte com a web' : 'Escreva a sua dúvida'"
        />
        <button type="submit" class="send" aria-label="Enviar" :disabled="chatSending || !draft.trim()">
          <ArrowUp :size="22" :stroke-width="2.5" />
        </button>
      </form>
    </template>
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { ArrowUp, Globe, Trash2 } from 'lucide-vue-next';
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import {
  CHAT_BASIS_LABELS,
  COMPLEXITY_LABELS,
  TUTOR_TONE_LABELS,
  type StudyModule,
  type StudyTrack,
  type TutorMessage,
} from '../academy.types';
import { useTutorQuestion, type TutorQuestion } from '../composables/useAcademyDrafts';
import PhoneAcademyMedal from './PhoneAcademyMedal.vue';
import PhoneAcademyPage from './PhoneAcademyPage.vue';

const props = defineProps<{
  track: StudyTrack;
  selectedModule: StudyModule | null;
  messages: TutorMessage[];
  chatLoading: boolean;
  chatSending: boolean;
  saving: boolean;
}>();
const emit = defineEmits<{ close: []; ask: [payload: TutorQuestion]; clear: [] }>();

/** a pergunta aparece na hora; o servidor só a devolve junto com a resposta */
const pending = ref('');
const { moduleId, draft, useWeb, webAllowed, starters, send } = useTutorQuestion(
  () => props.track,
  () => props.selectedModule,
  (payload) => {
    pending.value = payload.question;
    emit('ask', payload);
  },
);

/** "Socrático (perguntas guiadas)" não cabe no topo: fica a primeira palavra */
const sub = computed(
  () =>
    `${TUTOR_TONE_LABELS[props.track.tutor.tone].split(' (')[0]} · ${COMPLEXITY_LABELS[props.track.tutor.complexity]}`,
);
const about = computed(() => {
  const index = props.track.modules.findIndex((mod) => mod.id === moduleId.value);
  return index < 0 ? 'Trilha inteira' : `${index + 1}. ${props.track.modules[index]!.title}`;
});

function sourceOf(msg: TutorMessage): string {
  const basis = msg.basis.map((item) => CHAT_BASIS_LABELS[item] ?? item).join(', ');
  if (!msg.usedAi) return basis ? `Modo local, sem IA · ${basis}` : 'Modo local, sem IA';
  return basis ? `Com base em: ${basis}` : 'Escrito pelo tutor, com IA';
}

function ask(text: string) {
  if (!props.chatSending) send(text);
}
function askDraft() {
  if (!draft.value.trim() || props.chatSending) return;
  const text = draft.value;
  draft.value = '';
  send(text);
}

const page = ref<InstanceType<typeof PhoneAcademyPage> | null>(null);
const toEnd = () => void nextTick(() => page.value?.scrollToEnd());
onMounted(toEnd);
watch([() => props.messages.length, () => props.chatSending], toEnd);

// sem resposta (rede, servidor), a pergunta volta para o campo em vez de se perder
let before = 0;
watch(
  () => props.chatSending,
  (sending) => {
    if (sending) {
      before = props.messages.length;
      return;
    }
    if (props.messages.length === before && !draft.value) draft.value = pending.value;
    pending.value = '';
  },
);

async function clear() {
  const ok = await askConfirm({
    title: 'Limpar a conversa?',
    message: 'As perguntas e as respostas desta trilha são apagadas. Não dá para desfazer.',
    confirmText: 'Limpar',
    danger: true,
  });
  if (ok) emit('clear');
}
</script>

<style scoped src="./PhoneAcademyTutor.css"></style>
