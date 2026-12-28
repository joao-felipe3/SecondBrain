<template>
  <!-- Madeira com folhas claras e lisas, como os projetos no celular -->
  <section class="notes-panel" role="dialog" aria-label="Notas">
    <header class="head">
      <button v-if="current" type="button" class="link back" @click="opened = null">
        ‹ Todas as notas
      </button>
      <template v-else>
        <h2>Notas</h2>
        <button type="button" class="new" @click="newNote">+ Nova nota</button>
      </template>
      <button type="button" class="close" aria-label="Fechar Notas" @click="close">✕</button>
    </header>

    <div class="content">
      <NoteEditor v-if="current" :key="current.id" :note="current" @close="opened = null" />

      <template v-else>
        <div class="filters">
          <input
            v-if="notes.length"
            v-model="query"
            type="search"
            class="search"
            placeholder="Procurar nas notas"
            aria-label="Procurar nas notas"
          />
          <AreaPicker v-model="area" :items="notes" class="areas" />
        </div>

        <div v-if="tags.length" class="tags" role="group" aria-label="Filtrar por etiqueta">
          <button
            v-for="name in tags"
            :key="name"
            type="button"
            class="chip"
            :aria-pressed="tag === name"
            @click="tag = tag === name ? '' : name"
          >
            {{ name }}
          </button>
        </div>

        <p v-if="failed && !notes.length" class="empty" role="alert">
          Não foi possível abrir as notas agora.
          <button type="button" class="link" @click="ensure()">Tentar de novo</button>
        </p>
        <p v-else-if="!shown.length" class="empty">{{ emptyText }}</p>
        <ul v-else class="list" aria-label="Notas">
          <li v-for="{ note, name, preview, meta } in shown" :key="note.id">
            <button type="button" class="note" @click="opened = note">
              <span class="name">{{ name }}</span>
              <span v-if="preview" class="preview">{{ preview }}</span>
              <span class="meta">{{ meta }}</span>
            </button>
          </li>
        </ul>

        <details class="trash" @toggle="onTrash">
          <summary>Lixeira</summary>
          <p class="empty">
            O que você apaga fica aqui por {{ NOTE_TRASH_DAYS }} dias e depois some de vez.
          </p>
          <p v-if="trashFailed" class="empty" role="alert">Não foi possível abrir a lixeira agora.</p>
          <p v-else-if="trash && !trash.length" class="empty">A lixeira está vazia.</p>
          <ul v-else-if="trash" class="list" aria-label="Lixeira">
            <li v-for="note in trash" :key="note.id" class="trashed">
              <span class="name">
                {{ noteSummary(note).name }}
                <small>{{ trashText(note.deletedAt!) }}</small>
              </span>
              <button
                type="button"
                class="link"
                :aria-label="`Restaurar “${noteSummary(note).name}”`"
                @click="save(note)"
              >
                Restaurar
              </button>
            </li>
          </ul>
        </details>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useBackButton } from '~/composables/ui/useBackButton';
import { useLifeAreas } from '~/composables/useLifeAreas';
import { newNote, useNotes } from '~/composables/useNotes';
import { NO_AREA, areaName } from '~/composables/utils/lifeAreas';
import {
  NOTE_TRASH_DAYS,
  allTags,
  hasTag,
  noteDay,
  noteSummary,
  pinnedFirst,
  searchNotes,
  trashText,
} from '~/composables/utils/notes';
import AreaPicker from '~/features/areas/components/AreaPicker.vue';
import NoteEditor from '~/features/notes/components/NoteEditor.vue';

const { notes, trash, known, failed, isOpen, opened, ensure, loadTrash, save } = useNotes();
const { areas } = useLifeAreas();
void ensure();

const query = ref('');
const area = ref('');
const tags = computed(() => allTags(notes.value));
const tag = ref('');
// a etiqueta escolhida sumiu (apagada ou tirada da última nota): o filtro não fica preso nela
watch(tags, (names) => {
  if (tag.value && !names.includes(tag.value)) tag.value = '';
});
const shown = computed(() =>
  pinnedFirst(searchNotes(notes.value, query.value))
    .filter((note) => !tag.value || hasTag(note, tag.value))
    .map((note) => ({ note, area: areaName(areas.value, note.areaId) }))
    .filter(({ note, area: name }) => {
      if (!area.value) return true;
      return area.value === NO_AREA ? !name : note.areaId === area.value;
    })
    .map(({ note, area: name }) => {
      const { checks, ...text } = noteSummary(note);
      const meta = [
        note.pinned && '📌 fixada',
        noteDay(note.updatedAt),
        checks && `${checks} marcados`,
        name,
        note.isPrivate && '🔒 particular',
        ...(note.tags ?? []).map((name) => `#${name}`),
      ];
      return { note, ...text, meta: meta.filter(Boolean).join(' · ') };
    }),
);
const emptyText = computed(() => {
  if (notes.value.length) return 'Nenhuma nota com esse filtro.';
  return known.value ? 'Nenhuma nota ainda.' : 'Procurando…';
});

/** A nota aberta como está agora: as gravações mudam a lista, e não o que foi clicado. */
const current = computed(
  () => opened.value && (notes.value.find(({ id }) => id === opened.value!.id) ?? opened.value),
);

const trashFailed = ref(false);
async function onTrash({ target }: Event) {
  if ((target as HTMLDetailsElement).open) trashFailed.value = !(await loadTrash());
}

const close = () => {
  isOpen.value = false;
};
// no celular, voltar sai da nota e só depois da janela
useBackButton(() => {
  if (opened.value) opened.value = null;
  else close();
});
</script>

<style scoped>
.notes-panel {
  --ink: #2d1a0c;
  --ink-soft: #5b3d22;
  --sheet: #fcf6e8;
  --on-wood: #f6e4bd;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  height: 100%;
  overflow: hidden;
  border: 3px solid #1b0f08;
  border-radius: 14px;
  background:
    linear-gradient(rgba(38, 23, 14, 0.8), rgba(38, 23, 14, 0.8)),
    url('/imagens/phone/plank.webp') 0 0 / 420px;
  box-shadow:
    inset 0 0 0 1px rgba(214, 164, 92, 0.45),
    0 18px 40px rgba(0, 0, 0, 0.55);
  font: 400 1rem/1.4 var(--font-guild-body);
  color: var(--on-wood);
}

.head {
  display: flex;
  flex: none;
  align-items: center;
  gap: 0.8rem;
  min-height: 44px;
  padding: 0.9rem 1.2rem 0.7rem;
}

h2 {
  flex: 1;
  margin: 0;
  font: 400 1.7rem/1.2 var(--font-guild-title);
}

.new {
  min-height: 42px;
  padding: 0 1.1rem;
  border: 0;
  border-radius: 8px;
  background: linear-gradient(#9c2c1c, #6b1a10);
  color: #ffeccd;
  font: 600 0.94rem/1.2 var(--font-guild-body);
  cursor: pointer;
}

.new:hover,
.close:hover {
  filter: brightness(1.15);
}

.back {
  margin-right: auto;
}

.close {
  flex: none;
  width: 42px;
  height: 42px;
  border: 1px solid rgba(246, 228, 189, 0.4);
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.28);
  color: var(--on-wood);
  font-size: 1rem;
  cursor: pointer;
}

.content {
  flex: 1;
  min-height: 0;
  padding: 0.3rem 1.2rem 1.2rem;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: rgba(246, 228, 189, 0.4) transparent;
}

.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem 1rem;
  margin-bottom: 1rem;
}

.search {
  flex: 2 1 14rem;
  box-sizing: border-box;
  min-width: 0;
  min-height: 42px;
  padding: 0.25rem 0.8rem;
  border: 0;
  border-radius: 8px;
  background: var(--sheet);
  color: var(--ink);
  font: inherit;
}

.search::placeholder {
  color: #75583a;
  opacity: 1;
}

.areas {
  flex: 1 1 15rem;
}

.areas :deep(select) {
  min-height: 42px;
  border: 0;
  border-radius: 8px;
  background: var(--sheet);
  color: var(--ink);
  appearance: auto;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: -0.4rem 0 0.9rem;
}

.chip {
  min-height: 44px;
  padding: 0 0.9rem;
  overflow-wrap: anywhere;
  border: 1px solid rgba(246, 228, 189, 0.45);
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.28);
  color: var(--on-wood);
  font: inherit;
  font-size: 0.94rem;
  cursor: pointer;
}

.chip[aria-pressed='true'] {
  border-color: #ffd98a;
  background: var(--sheet);
  color: var(--ink);
}

.empty {
  margin: 0.6rem 0;
}

.list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(17rem, 100%), 1fr));
  gap: 0.8rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.note,
.trashed {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  padding: 0.85rem 1rem;
  border: 0;
  border-radius: 10px;
  background: var(--sheet);
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.4);
  color: var(--ink);
}

.note {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.note:hover {
  background: #fffdf6;
}

.name {
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 1.05rem;
  font-weight: 600;
  line-height: 1.3;
}

.name small {
  display: block;
  font-size: 0.88rem;
  font-weight: 400;
  color: var(--ink-soft);
}

.preview {
  display: -webkit-box;
  overflow: hidden;
  overflow-wrap: anywhere;
  font-size: 0.95rem;
  white-space: pre-line;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
}

.meta {
  margin-top: auto;
  padding-top: 0.2rem;
  font-size: 0.85rem;
  color: var(--ink-soft);
}

.trash {
  margin-top: 1rem;
}

.trash summary {
  width: fit-content;
  min-height: 44px;
  line-height: 44px;
  cursor: pointer;
}

.trashed {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.link {
  flex: none;
  min-height: 42px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}

.notes-panel :is(button, input, summary):focus-visible {
  outline: 3px solid #ffd98a;
  outline-offset: 2px;
}

/* sobre a folha clara, o contorno dourado sumiria */
.trashed .link:focus-visible {
  outline-color: #8e1408;
}

@media (max-width: 600px) {
  .head {
    padding: 0.7rem 1rem 0.5rem;
  }

  .content {
    padding: 0.3rem 1rem 1.2rem;
  }

  .new,
  .search,
  .link,
  .areas :deep(select) {
    min-height: 44px;
  }

  .close {
    width: 44px;
    height: 44px;
  }

  .list {
    gap: 0.6rem;
  }
}
</style>
