<template>
  <!-- Da nota saem cartões para a revisão (Fase 18, item 17): a pessoa confere cada um antes de guardar -->
  <section class="note-cards" aria-label="Cartões da nota">
    <header>
      <button type="button" class="link" @click="emit('close')">‹ Voltar à nota</button>
      <h3>Cartões da nota</h3>
    </header>

    <p v-if="!known" role="status">Procurando as suas trilhas…</p>
    <p v-else-if="!choices.length">
      Os cartões ficam numa trilha de estudo, e ainda não há nenhuma. Crie a primeira na Academia dos
      Sábios.
    </p>
    <template v-else>
      <div class="where">
        <label>
          Trilha
          <select v-model="trackId">
            <option v-if="!trackId" value="" disabled>Escolha</option>
            <option v-for="{ id, title } in choices" :key="id" :value="id">{{ title }}</option>
          </select>
        </label>
        <label v-if="track?.modules.length">
          Módulo
          <select v-model="moduleId">
            <option value="">Trilha inteira</option>
            <option v-for="(mod, i) in track.modules" :key="mod.id" :value="mod.id">
              {{ i + 1 }}. {{ mod.title }}
            </option>
          </select>
        </label>
      </div>

      <div v-if="track" class="ai">
        <button v-if="canAsk" type="button" :disabled="asking" @click="suggest">
          {{ asking ? 'Lendo a nota…' : '✨ Sugerir com a IA' }}
        </button>
        <template v-else>
          <p>{{ whyNot }}</p>
          <button v-if="canAllow" type="button" :disabled="asking" @click="allow">
            Usar as minhas notas nesta trilha
          </button>
        </template>
        <p v-if="notice" role="status">{{ notice }}</p>
      </div>

      <ol ref="list" aria-label="Prévia dos cartões">
        <li v-for="(card, i) in cards" :key="card.key">
          <label>
            <span>Pergunta<small v-if="card.source === 'ai'"> · ✨ da IA</small></span>
            <textarea
              v-model="card.front"
              rows="1"
              :maxlength="CARD_LIMITS.front"
              placeholder="O que você quer lembrar?"
              @input="card.touched = true"
            ></textarea>
          </label>
          <label>
            Resposta
            <textarea
              v-model="card.back"
              rows="2"
              :maxlength="CARD_LIMITS.back"
              @input="card.touched = true"
            ></textarea>
          </label>
          <button
            type="button"
            class="drop"
            title="Descartar"
            :aria-label="`Descartar o cartão ${i + 1}`"
            @click="cards.splice(i, 1)"
          >
            ✕
          </button>
        </li>
      </ol>

      <footer>
        <button type="button" :disabled="cards.length >= CARD_LIMITS.batch" @click="add">
          + Cartão
        </button>
        <button type="button" class="save" :disabled="saving || !track || !ready.length" @click="store">
          {{ saveText }}
        </button>
      </footer>
    </template>
  </section>
</template>

<script lang="ts">
interface Draft extends NoteCard {
  key: number;
  /** A pessoa mexeu nele: uma sugestão nova não o tira da prévia. */
  touched: boolean;
}
/** O que foi escrito e ainda não foi guardado, por nota, enquanto o app está aberto. */
const unsaved = new Map<string, { text: string; mine: Draft[] }>();
let made = 0;
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { apiErrorMessage } from '~/composables/api/http';
import { useBackButton } from '~/composables/ui/useBackButton';
import { notify } from '~/composables/ui/useNotice';
import { useApiFetch } from '~/composables/useApiFetch';
import { useStudyOutline } from '~/composables/useStudyOutline';
import {
  CARD_LIMITS,
  blankCard,
  cardsFromText,
  isEmptyCard,
  isFullCard,
  type NoteCard,
} from '~/composables/utils/noteCards';
import type { Note, NoteLink } from '~/composables/utils/notes';

const props = defineProps<{ note: Note; text: string }>();
const emit = defineEmits<{ close: []; saved: [link: NoteLink] }>();

const { post, patch } = useApiFetch();
const { tracks, known, refresh, trackOfModule } = useStudyOutline();
void refresh();

// ---- para onde vão

const linked = (kind: NoteLink['kind']) => props.note.links?.find((link) => link.kind === kind)?.id;
const trackId = ref('');
const moduleId = ref('');
const choices = computed(() =>
  tracks.value.filter(({ id, status }) => status !== 'archived' || id === trackId.value),
);
const track = computed(() => tracks.value.find(({ id }) => id === trackId.value));

/** O módulo da nota, a trilha dela, a do projeto dela ou a única que existe; senão, a pessoa escolhe. */
function guess() {
  const mod = linked('module');
  const ofModule = mod && trackOfModule(mod);
  const project = linked('project');
  const open = tracks.value.filter(({ status }) => status !== 'archived');
  const found =
    ofModule ||
    tracks.value.find(({ id }) => id === linked('track')) ||
    open.find(({ projectId }) => projectId && projectId === project) ||
    (open.length === 1 ? open[0] : undefined);
  trackId.value = found?.id ?? '';
  moduleId.value = ofModule && mod ? mod : '';
}
watch(known, (ok) => ok && !trackId.value && guess(), { immediate: true });
watch(track, (now) => {
  if (!now?.modules.some(({ id }) => id === moduleId.value)) moduleId.value = '';
});

// ---- a prévia

const draftOf = (card: NoteCard): Draft => ({ ...card, key: made++, touched: false });
const before = unsaved.get(props.note.id);
const cards = ref<Draft[]>([
  ...(before?.mine ?? []),
  // o mesmo texto já deu estes cartões; outro trecho traz os dele
  ...(before?.text === props.text ? [] : cardsFromText(props.text).map(draftOf)),
]);
const ready = computed(() => cards.value.filter(isFullCard));
const list = ref<HTMLElement | null>(null);

async function add() {
  cards.value.push(draftOf(blankCard()));
  await nextTick();
  list.value?.querySelector<HTMLElement>('li:last-child textarea')?.focus();
}

// ---- a IA, se a pessoa quiser

const asking = ref(false);
const notice = ref('');
const canAllow = computed(
  () => !props.note.isPrivate && track.value?.allowAi && !track.value.useMyNotes,
);
const canAsk = computed(() => !props.note.isPrivate && track.value?.allowAi && track.value.useMyNotes);
const whyNot = computed(() => {
  if (props.note.isPrivate) return 'A nota é particular: a IA não lê nem ela, nem os cartões dela.';
  if (!track.value?.allowAi) return 'A IA está desligada nesta trilha.';
  return 'Para a IA sugerir cartões, ela precisa poder ler as suas notas. As particulares nunca vão.';
});

async function ask(run: () => Promise<void>, fallback: string) {
  if (asking.value) return;
  asking.value = true;
  notice.value = '';
  try {
    await run();
  } catch (error) {
    notice.value = apiErrorMessage(error, fallback);
  } finally {
    asking.value = false;
  }
}
const allow = () =>
  ask(async () => {
    await patch(`/academy/tracks/${trackId.value}`, { privacy: { useMyNotes: true } });
    await refresh();
  }, 'Não foi possível mudar a trilha agora.');
const suggest = () =>
  ask(async () => {
    const path = `/academy/tracks/${trackId.value}/note-cards/draft`;
    const { cards: found, notice: said } = await post<{ cards: NoteCard[]; notice?: string }>(path, {
      noteId: props.note.id,
      text: props.text,
      moduleId: moduleId.value || null,
    });
    notice.value = said ?? '';
    if (!found.length) return;
    // as sugestões tomam o lugar do que ninguém mexeu
    const mine = cards.value.filter(({ touched }) => touched);
    cards.value = [
      ...mine,
      ...found.map(({ front, back }) => draftOf({ front, back, source: 'ai' })),
    ].slice(0, CARD_LIMITS.batch);
  }, 'A IA não respondeu agora. Dá para escrever os cartões à mão.');

// ---- guardar

const saving = ref(false);
const plural = (n: number) => (n === 1 ? '1 cartão' : `${n} cartões`);
const saveText = computed(() => {
  if (saving.value) return 'Guardando…';
  return ready.value.length ? `Guardar ${plural(ready.value.length)}` : 'Guardar';
});

async function store() {
  if (saving.value || !track.value || !ready.value.length) return;
  saving.value = true;
  const sent = [...ready.value];
  const link: NoteLink = moduleId.value
    ? { kind: 'module', id: moduleId.value }
    : { kind: 'track', id: trackId.value };
  try {
    const { cards: kept, skipped } = await post<{ cards: unknown[]; skipped: number }>(
      `/academy/tracks/${trackId.value}/note-cards`,
      {
        noteId: props.note.id,
        moduleId: moduleId.value || null,
        cards: sent.map(({ front, back, source }) => ({
          front: front.trim(),
          back: back.trim(),
          source,
        })),
      },
    );
    const repeated = skipped ? ` ${plural(skipped)} já ${skipped === 1 ? 'existia' : 'existiam'}.` : '';
    if (kept.length) {
      notify(`${plural(kept.length)} na revisão de “${track.value.title}”.${repeated}`, 'success');
      emit('saved', link);
    } else notify('Essas perguntas já estão no baralho da trilha.', 'info');
    // o que ficou pela metade continua aqui
    cards.value = cards.value.filter((card) => !sent.includes(card) && !isEmptyCard(card));
    if (!cards.value.length) emit('close');
  } catch (error) {
    notify(apiErrorMessage(error, 'Não foi possível guardar os cartões agora.'), 'error');
  } finally {
    saving.value = false;
  }
}

// fechar a janela não perde o que foi escrito: volta na próxima vez que a prévia desta nota abrir
onBeforeUnmount(() => {
  const mine = cards.value.filter((card) => card.touched && !isEmptyCard(card));
  if (mine.length) unsaved.set(props.note.id, { text: props.text, mine });
  else unsaved.delete(props.note.id);
});
useBackButton(() => emit('close'));
</script>

<style scoped>
.note-cards {
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
  box-sizing: border-box;
  min-height: 100%;
  padding: 1rem 1.4rem 0;
  border-radius: 10px;
  background: var(--sheet);
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.45);
  color: var(--ink);
}

header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 1rem;
}

h3,
p {
  margin: 0;
}

h3 {
  font-size: 1.2rem;
  font-weight: 600;
}

.where,
.ai,
footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
}

.where label {
  display: grid;
  flex: 1 1 12rem;
  min-width: 0;
}

.ai p {
  flex: 1 1 16rem;
  color: var(--ink-soft);
  font-size: 0.94rem;
}

select,
textarea,
button {
  box-sizing: border-box;
  min-width: 0;
  min-height: 42px;
  padding: 0.3rem 0.7rem;
  border: 1px solid #a98a5d;
  border-radius: 8px;
  background: #fffdf6;
  color: inherit;
  font: inherit;
}

select {
  width: 100%;
  appearance: auto;
}

textarea {
  display: block;
  width: 100%;
  line-height: 1.4;
  resize: none;
  field-sizing: content;
}

textarea::placeholder {
  color: #75583a;
  opacity: 1;
}

button {
  background: none;
  cursor: pointer;
}

button:disabled {
  opacity: 0.6;
  cursor: default;
}

.link {
  padding: 0;
  border: 0;
  text-decoration: underline;
  text-underline-offset: 4px;
}

ol {
  display: grid;
  gap: 0.7rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr) auto;
  align-items: start;
  gap: 0.3rem 0.8rem;
  padding: 0.4rem 0.4rem 0.7rem 0.8rem;
  border: 1px solid #dcc79f;
  border-radius: 8px;
}

.drop {
  align-self: center;
  width: 44px;
  padding: 0;
  border: 0;
}

small {
  color: var(--ink-soft);
}

/* guardar fica à mão mesmo com muitos cartões */
footer {
  position: sticky;
  /* até a borda da janela, por cima da margem do painel */
  bottom: -1.2rem;
  justify-content: space-between;
  margin-top: auto;
  padding: 0.7rem 0 0.9rem;
  border-top: 1px solid #dcc79f;
  background: var(--sheet);
}

.save {
  border-color: #6b1a10;
  background: linear-gradient(#9c2c1c, #6b1a10);
  color: #ffeccd;
}

.note-cards :is(button, select, textarea):focus-visible {
  outline: 2px solid #8e1408;
  outline-offset: 2px;
}

@media (max-width: 600px) {
  .note-cards {
    gap: 0.6rem;
    padding: 0.5rem 1rem 0;
  }

  .where {
    flex-wrap: nowrap;
  }

  .where label {
    flex-basis: 0;
  }

  select,
  textarea,
  button {
    min-height: 44px;
  }

  li {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  li label:nth-child(2) {
    grid-row: 2;
    grid-column: 1 / -1;
    padding-right: 0.4rem;
  }
}
</style>
