<template>
  <ScrollPanel
    title="Notas"
    :subtitle="current ? undefined : 'O que você quer guardar, sem prazo nem cobrança'"
    @close="close"
  >
    <NoteEditor v-if="current" :key="current.id" :note="current" @close="opened = null" />

    <template v-else>
      <div class="top">
        <button type="button" class="new" @click="newNote">Nova nota</button>
        <input
          v-if="notes.length"
          v-model="query"
          type="search"
          class="search"
          placeholder="Procurar nas notas"
          aria-label="Procurar nas notas"
        />
      </div>
      <AreaPicker v-model="area" :items="notes" class="areas" />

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
  </ScrollPanel>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';
import { useBackButton } from '~/composables/ui/useBackButton';
import { useLifeAreas } from '~/composables/useLifeAreas';
import { newNote, useNotes } from '~/composables/useNotes';
import { NO_AREA, areaName } from '~/composables/utils/lifeAreas';
import {
  NOTE_TRASH_DAYS,
  noteDay,
  noteSummary,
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
const shown = computed(() =>
  searchNotes(notes.value, query.value)
    .map((note) => ({ note, area: areaName(areas.value, note.areaId) }))
    .filter(({ note, area: name }) => {
      if (!area.value) return true;
      return area.value === NO_AREA ? !name : note.areaId === area.value;
    })
    .map(({ note, area: name }) => {
      const { checks, ...text } = noteSummary(note);
      const meta = [
        noteDay(note.updatedAt),
        checks && `${checks} marcados`,
        name,
        note.isPrivate && '🔒 particular',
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
.top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem 1.2rem;
  margin-bottom: 0.7rem;
}

/* a mesma faixa vermelha dos Vencimentos e da Revisão da Semana */
.new {
  padding: 0.35rem 1.5rem;
  border: 0;
  background:
    linear-gradient(180deg, rgba(255, 225, 190, 0.18), transparent 45%),
    linear-gradient(180deg, #8f2a1b, #5a130b);
  clip-path: polygon(0 0, 100% 0, 94% 50%, 100% 100%, 0 100%, 6% 50%);
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.3rem;
  color: #f8e3b4;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
  cursor: pointer;
}

.new:hover {
  filter: brightness(1.15);
}

/* o recorte da faixa esconderia o contorno do foco */
.new:focus-visible {
  text-decoration: underline;
  text-underline-offset: 4px;
  filter: brightness(1.25);
}

.search {
  flex: 1 1 12rem;
  box-sizing: border-box;
  min-width: 0;
  min-height: 2.5rem;
  padding: 0.25rem 0.6rem;
  border: 1.5px solid rgba(36, 16, 2, 0.5);
  border-radius: 5px;
  background: rgba(255, 252, 242, 0.9);
  color: var(--ink);
  font: inherit;
  font-size: 1.15rem;
}

.search::placeholder {
  color: #7d6343;
  opacity: 1;
}

.areas {
  margin-bottom: 0.7rem;
}

.empty {
  margin: 0.6rem 0;
  font-size: 1.15rem;
  font-style: italic;
  color: var(--ink-soft);
}

.list {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.note,
.trashed {
  box-sizing: border-box;
  width: 100%;
  padding: 0.6rem 0.75rem;
  border: 2px solid rgba(36, 16, 2, 0.4);
  border-radius: 7px 11px 8px 10px;
  background: rgba(255, 247, 222, 0.62);
  color: inherit;
}

.note {
  display: grid;
  gap: 0.1rem;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.note:hover {
  background: rgba(255, 250, 235, 0.95);
}

.name {
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 1.3rem;
  line-height: 1.2;
}

.name small {
  display: block;
  font-size: 1rem;
  color: var(--ink-soft);
}

.preview {
  display: -webkit-box;
  overflow: hidden;
  overflow-wrap: anywhere;
  font-size: 1.1rem;
  line-height: 1.25;
  color: var(--ink-soft);
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.meta {
  font-size: 1rem;
  font-style: italic;
  color: var(--ink-soft);
}

.trash {
  margin-top: 1.2rem;
}

.trash summary {
  min-height: 44px;
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.2rem;
  line-height: 44px;
  color: var(--ink-soft);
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
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 1.1rem;
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}

.search:focus-visible,
.note:focus-visible,
.link:focus-visible,
.trash summary:focus-visible {
  outline: 2px solid #8e1408;
  outline-offset: 2px;
}

@media (max-width: 600px) {
  .new {
    flex: 1 1 100%;
    min-height: 48px;
  }

  .search,
  .link {
    min-height: 44px;
    font-size: 1rem;
  }

  .name {
    font-size: 1.05rem;
  }

  .preview,
  .empty {
    font-size: 0.95rem;
  }

  .meta,
  .name small {
    font-size: 0.88rem;
  }
}
</style>
