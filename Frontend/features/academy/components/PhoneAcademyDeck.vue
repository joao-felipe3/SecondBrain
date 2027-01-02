<!-- O baralho no celular: todos os cartões da trilha, com o dia em que cada um volta. Tocar num cartão abre a edição. -->
<template>
  <div v-if="track.modules.length" class="lf-pick">
    <label>
      <span class="lf-small">Mostrar</span>
      <strong>{{ shownName }}</strong
      ><span aria-hidden="true">▾</span>
      <select
        aria-label="Filtrar por módulo"
        :value="moduleId"
        @change="$emit('filter', ($event.target as HTMLSelectElement).value)"
      >
        <option value="">Todos os módulos</option>
        <option v-for="(mod, i) in track.modules" :key="mod.id" :value="mod.id">
          {{ i + 1 }}. {{ mod.title }}
        </option>
      </select>
    </label>
  </div>

  <p v-if="stats.total" class="lf-small lf-center">
    {{ stats.newCount }} {{ stats.newCount === 1 ? 'novo' : 'novos' }} · {{ stats.learning }} em fixação
    · {{ stats.mature }} {{ stats.mature === 1 ? 'firme' : 'firmes' }}
  </p>

  <ul v-if="shown.length" class="lf-list">
    <li v-for="card in shown" :key="card.id">
      <button type="button" class="lf-item deck-item" @click="$emit('edit', card)">
        <strong>{{ card.front }}</strong>
        <span class="lf-small"
          >{{ whereOf(card) }} · {{ backOn(card)
          }}<template v-if="noteOf(card)"> · 📝 {{ noteOf(card) }}</template></span
        >
      </button>
      <Pencil :size="16" class="deck-pen" aria-hidden="true" />
    </li>
  </ul>
  <div v-else class="lf-blank">
    <PhoneAcademyMedal name="scrolls" />
    <p>
      <strong>{{ moduleId ? 'Nenhum cartão neste módulo' : 'O baralho está vazio' }}</strong>
      Gere cartões a partir de um módulo ou escreva o primeiro.
    </p>
  </div>
</template>

<script setup lang="ts">
import { Pencil } from 'lucide-vue-next';
import { computed } from 'vue';
import { useNotes } from '~/composables/useNotes';
import { noteSummary } from '~/composables/utils/notes';
import type { StudyTrack } from '../academy.types';
import { formatNextDueLabel, type Flashcard, type ReviewStats } from '../academy-practice.types';
import PhoneAcademyMedal from './PhoneAcademyMedal.vue';

const props = defineProps<{
  track: StudyTrack;
  cards: Flashcard[];
  stats: ReviewStats;
  /** vazio: todos */
  moduleId: string;
}>();
defineEmits<{ filter: [moduleId: string]; edit: [card: Flashcard] }>();

const shown = computed(() =>
  props.moduleId ? props.cards.filter((card) => card.moduleId === props.moduleId) : props.cards,
);
const indexOf = (id: string | null) => props.track.modules.findIndex((mod) => mod.id === id);
const shownName = computed(() => {
  const index = indexOf(props.moduleId);
  return index < 0 ? 'Todos os módulos' : `${index + 1}. ${props.track.modules[index]!.title}`;
});

function whereOf(card: Flashcard): string {
  const index = indexOf(card.moduleId);
  return index < 0 ? 'Geral' : `Módulo ${index + 1}`;
}
const { notes, ensure } = useNotes();
void ensure();
/** A nota de onde o cartão saiu; tocar no cartão mostra como abri-la. */
function noteOf({ noteId }: Flashcard): string {
  const note = noteId && notes.value.find(({ id }) => id === noteId);
  return note ? noteSummary(note).name : '';
}
function backOn(card: Flashcard): string {
  if (!card.srs.repetitions) return 'novo';
  const due = formatNextDueLabel(card.dueAt);
  return due === 'Agora' ? 'para hoje' : `volta ${due}`;
}
</script>

<style scoped>
.deck-item {
  min-height: 44px;
}

.deck-pen {
  flex: none;
  margin-right: 8px;
  color: #a06b3c;
}
</style>
