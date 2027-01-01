<template>
  <section class="profile-form" aria-label="Captura rápida e fios abertos">
    <!-- Captura em até 5 segundos (Item 7) -->
    <article class="profile-card">
      <h3>⚡ Captura rápida (5 segundos)</h3>
      <p class="kitchen-muted">
        Anote agora e organize depois — o app sugere a categoria localmente (sem IA) e nunca escreve nem
        envia mensagem para ela.
      </p>
      <form class="review-form" @submit.prevent="submitQuickCapture">
        <div class="editor-grid">
          <label>
            <span>O que você quer lembrar? *</span>
            <input
              ref="captureInput"
              v-model="captureText"
              type="text"
              class="kitchen-input"
              required
              maxlength="1200"
              data-input="quick-capture-text"
              placeholder="Ex.: Ela disse que ama peônias e calça 37"
            />
          </label>
          <label>
            <span>Origem</span>
            <select v-model="captureOrigin" class="kitchen-select" data-select="quick-capture-origin">
              <option v-for="(label, key) in NOTE_ORIGIN_LABELS" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
          </label>
        </div>
        <div class="editor-footer">
          <button
            type="submit"
            class="kitchen-btn is-primary"
            :disabled="busy || !captureText.trim()"
            data-action="submit-quick-capture"
          >
            Guardar agora
          </button>
          <button
            v-if="voiceSupported"
            type="button"
            class="kitchen-btn is-secondary is-sm"
            :disabled="busy"
            @click="toggleVoice"
          >
            {{ listening ? '⏹️ Parar voz' : '🎙️ Ditar por voz' }}
          </button>
          <span v-else class="kitchen-muted">🎙️ Para ditar, use o microfone do teclado.</span>
        </div>
      </form>
    </article>

    <!-- Caixa a organizar (Item 8) -->
    <article v-if="inboxNotes.length > 0" class="profile-card">
      <h3>📥 Caixa a organizar ({{ inboxNotes.length }})</h3>
      <ul class="peri-workout-list">
        <li v-for="item in inboxNotes" :key="item.id" class="peri-workout-item">
          <div>
            <p class="slot-active-meal">{{ item.text }}</p>
            <p v-if="item.suggestedCategory" class="kitchen-muted">
              Sugestão local: <strong>{{ NOTE_CATEGORY_LABELS[item.suggestedCategory] }}</strong> ({{
                item.suggestedReason
              }})
            </p>
          </div>
          <div class="slot-quick-actions">
            <select
              :value="selectedCategoryFor(item)"
              class="kitchen-select is-xs"
              :aria-label="`Categoria para: ${item.text.slice(0, 40)}`"
              :data-inbox-category="item.id"
              @change="onInboxCategoryChange(item.id, $event)"
            >
              <option v-for="(label, key) in ORGANIZE_CATEGORIES" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
            <button
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              :data-accept-suggestion="item.id"
              @click="
                emit('organize-note', item.id, {
                  category: selectedCategoryFor(item),
                  inInbox: false,
                })
              "
            >
              Mover para {{ NOTE_CATEGORY_LABELS[selectedCategoryFor(item)] }}
            </button>
            <button
              type="button"
              class="kitchen-btn is-ghost is-xs"
              :disabled="busy"
              :data-delete-inbox="item.id"
              @click="emit('delete-note', item.id)"
            >
              Remover
            </button>
          </div>
        </li>
      </ul>
    </article>

    <!-- Fios abertos, Boas notícias e Próxima conversa (Itens 9, 10, 11 e 12) -->
    <article class="profile-card">
      <h3>🧵 Fios abertos, Boas notícias &amp; Próxima conversa</h3>
      <p class="kitchen-muted">
        Lembretes discretos para perguntar como foi, comemorar dias depois ou puxar assunto quando se
        verem. O app só lembra — nunca redige nem envia mensagens.
      </p>

      <form class="review-form" @submit.prevent="submitThread">
        <div class="editor-grid">
          <label>
            <span>Tipo</span>
            <select v-model="threadForm.kind" class="kitchen-select" data-select="thread-kind">
              <option v-for="(label, key) in THREAD_KIND_LABELS" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
          </label>
          <label>
            <span>Assunto / acontecimento *</span>
            <input
              v-model="threadForm.title"
              type="text"
              class="kitchen-input"
              required
              data-input="thread-title"
              placeholder="Ex.: Apresentação no trabalho / Promoção / Perguntar da viagem"
            />
          </label>
          <label>
            <span>{{ THREAD_DATE_LABELS[threadForm.kind] }}</span>
            <input v-model="threadForm.targetDate" type="date" class="kitchen-input" />
          </label>
          <label>
            <span>Detalhes (opcional)</span>
            <input v-model="threadForm.details" type="text" class="kitchen-input" />
          </label>
        </div>
        <p v-if="THREAD_HINTS[threadForm.kind]" class="kitchen-muted">
          {{ THREAD_HINTS[threadForm.kind] }}
        </p>
        <button
          type="submit"
          class="kitchen-btn is-secondary is-sm"
          :disabled="busy || !threadForm.title.trim()"
          data-action="add-thread"
        >
          + Adicionar fio aberto
        </button>
      </form>

      <div v-if="nextChatThreads.length > 0" class="cycle-sync-block">
        <h4>💬 Para a próxima conversa ({{ nextChatThreads.length }})</h4>
        <ul class="peri-workout-list">
          <li v-for="t in nextChatThreads" :key="t.id" class="peri-workout-item">
            <div>
              <strong>{{ t.title }}</strong>
              <p v-if="t.details" class="kitchen-muted">{{ t.details }}</p>
            </div>
            <button
              type="button"
              class="kitchen-btn is-ghost is-xs"
              :disabled="busy"
              @click="emit('update-thread', t.id, { status: 'followed_up' })"
            >
              Já conversei
            </button>
          </li>
        </ul>
      </div>

      <div v-if="openEventThreads.length > 0" class="cycle-sync-block">
        <h4>📌 Fios em aberto ({{ openEventThreads.length }})</h4>
        <ul class="peri-workout-list">
          <li v-for="t in openEventThreads" :key="t.id" class="peri-workout-item">
            <div>
              <strong>{{ t.title }}</strong>
              <p class="kitchen-muted">
                {{ THREAD_KIND_LABELS[t.kind] }}
                <template v-if="t.followUpDate">
                  · lembrar em {{ formatShortDate(t.followUpDate) }}
                </template>
              </p>
            </div>
            <div class="slot-quick-actions">
              <button
                type="button"
                class="kitchen-btn is-secondary is-xs"
                :disabled="busy"
                @click="emit('update-thread', t.id, { status: 'followed_up' })"
              >
                Perguntei / comemorei
              </button>
              <button
                type="button"
                class="kitchen-btn is-ghost is-xs"
                :disabled="busy"
                @click="emit('delete-thread', t.id)"
              >
                Remover
              </button>
            </div>
          </li>
        </ul>
      </div>

      <div v-if="goodNewsArchive.length > 0" class="ethics-note-box">
        <strong>🌟 Boas notícias guardadas (para um dia em que ela duvide de si)</strong>
        <ul class="peri-workout-list">
          <li v-for="g in goodNewsArchive" :key="g.id" class="peri-workout-item">
            <div>
              <strong>{{ g.title }}</strong>
              <span v-if="g.targetDate" class="kitchen-muted">
                · {{ formatShortDate(g.targetDate) }}</span
              >
              <p v-if="g.details" class="kitchen-muted">{{ g.details }}</p>
            </div>
          </li>
        </ul>
      </div>
    </article>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from 'vue';
import { useRoomDraft } from '~/composables/useRoomDraft';
import { formatShortDate } from '~/features/home/kitchen.types';
import {
  NOTE_CATEGORY_LABELS,
  NOTE_ORIGIN_LABELS,
  THREAD_KIND_LABELS,
  type NoteCategory,
  type NoteOrigin,
  type RelationshipNoteItem,
  type RelationshipThreadItem,
  type ThreadKind,
  type ThreadStatus,
} from '../relationships.types';
import { useAfterSave } from '../composables/useAfterSave';
import { useDictation } from '~/composables/ui/useDictation';

const props = defineProps<{
  personId: string;
  notes: RelationshipNoteItem[];
  threads: RelationshipThreadItem[];
  busy: boolean;
}>();

const emit = defineEmits<{
  'quick-capture': [payload: { personId: string; text: string; origin: NoteOrigin; inInbox: boolean }];
  'organize-note': [noteId: string, payload: { category: NoteCategory; inInbox: boolean }];
  'delete-note': [noteId: string];
  'add-thread': [
    payload: {
      personId: string;
      title: string;
      kind: ThreadKind;
      targetDate?: string | null;
      details?: string;
    },
  ];
  'update-thread': [threadId: string, payload: { status: ThreadStatus }];
  'delete-thread': [threadId: string];
}>();

const afterSave = useAfterSave();
const captureInput = ref<HTMLInputElement | null>(null);
const captureText = ref('');

const { listening, voiceSupported, toggleVoice } = useDictation((text) => {
  captureText.value = captureText.value ? `${captureText.value} ${text}` : text;
});

// quem veio da captura de fora já chega com o texto e o cursor no lugar
onMounted(async () => {
  const carried = useRoomDraft().take();
  if (carried === null) return;
  captureText.value = carried;
  await nextTick();
  captureInput.value?.focus();
});
const captureOrigin = ref<NoteOrigin>('she_told');
const inboxChoices = reactive<Record<string, NoteCategory>>({});

const ORGANIZE_CATEGORIES: Record<string, string> = Object.fromEntries(
  Object.entries(NOTE_CATEGORY_LABELS).filter(([key]) => key !== 'inbox'),
);

function selectedCategoryFor(item: RelationshipNoteItem): NoteCategory {
  return inboxChoices[item.id] ?? item.suggestedCategory ?? 'general';
}

function onInboxCategoryChange(noteId: string, event: Event) {
  const val = (event.target as HTMLSelectElement | null)?.value as NoteCategory | undefined;
  if (val) inboxChoices[noteId] = val;
}

const THREAD_DATE_LABELS: Record<ThreadKind, string> = {
  event: 'Quando vai ser (opcional)',
  good_news: 'Quando aconteceu (opcional)',
  next_chat: 'Quando vão se ver (opcional)',
  goal_milestone: 'Data do marco (opcional)',
};

const THREAD_HINTS: Partial<Record<ThreadKind, string>> = {
  event: 'O lembrete chega no dia seguinte, para você perguntar como foi.',
  good_news: 'O lembrete chega quatro dias depois, para comemorar de novo.',
};

const threadForm = reactive({
  kind: 'event' as ThreadKind,
  title: '',
  targetDate: '',
  details: '',
});

const inboxNotes = computed(() => props.notes.filter((n) => n.inInbox));
const nextChatThreads = computed(() =>
  props.threads.filter((t) => t.status === 'open' && t.kind === 'next_chat'),
);
const openEventThreads = computed(() =>
  props.threads.filter((t) => t.status === 'open' && t.kind !== 'next_chat'),
);
const goodNewsArchive = computed(() =>
  props.threads.filter((t) => t.kind === 'good_news' && t.savedForHardDays),
);

function submitQuickCapture() {
  const sent = captureText.value;
  if (!sent.trim()) return;
  emit('quick-capture', {
    personId: props.personId,
    text: sent.trim(),
    origin: captureOrigin.value,
    inInbox: true,
  });
  afterSave(() => {
    // o que foi escrito enquanto salvava fica
    if (captureText.value === sent) captureText.value = '';
  });
}

function submitThread() {
  if (!threadForm.title.trim()) return;
  emit('add-thread', {
    personId: props.personId,
    title: threadForm.title.trim(),
    kind: threadForm.kind,
    targetDate: threadForm.targetDate || null,
    details: threadForm.details.trim(),
  });
  afterSave(() => {
    threadForm.title = '';
    threadForm.targetDate = '';
    threadForm.details = '';
  });
}
</script>
