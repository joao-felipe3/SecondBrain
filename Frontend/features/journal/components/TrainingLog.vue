<template>
  <EvolutionPanel title="O que eu fiz?" state="ready">
    <div class="log">
      <p v-if="!days.length && loading" class="hint">Lendo as sessões…</p>
      <p v-else-if="!days.length && !failed" class="hint">
        Nenhuma sessão ainda. As de foco e o trabalho que você confirmar no “Encerrar o dia” aparecem
        aqui.
      </p>
      <section v-for="day in days" :key="day.day" class="day">
        <h4>{{ dayTitle(day.day) }}</h4>
        <p class="hint">{{ dayTotal(day) }}</p>
        <ul>
          <li
            v-for="entry in day.entries"
            :key="entry.id"
            class="entry"
            :class="{ 'is-confirmed': !entry.timed }"
          >
            <strong>{{ entry.task?.name ?? 'Sem tarefa' }}</strong>
            <span class="hint">{{ entryText(entry) }}</span>
            <span v-for="line in noteLines(entry)" :key="line" class="note">{{ line }}</span>
            <div class="tools">
              <QualityScale
                v-if="entry.ratable"
                :value="entry.quality"
                :label="`Qualidade da sessão: ${entry.task?.name ?? 'sem tarefa'}`"
                :disabled="saving === entry.id"
                @rate="rate(entry, $event)"
              />
              <button
                v-if="entry.task"
                type="button"
                class="link"
                :aria-expanded="opened === entry.id"
                @click="toggleStory(entry)"
              >
                História da tarefa
              </button>
            </div>
            <ul v-if="opened === entry.id && story" class="story">
              <li v-for="line in storyLines(story)" :key="line">{{ line }}</li>
            </ul>
          </li>
        </ul>
      </section>
      <p v-if="failed" class="hint" role="status">
        Não foi possível ler ou guardar agora.
        <button type="button" class="link" @click="load(next)">Tentar de novo</button>
      </p>
      <button v-else-if="next" type="button" class="more" :disabled="loading" @click="load(next)">
        Ver semanas anteriores
      </button>
    </div>
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import QualityScale from './QualityScale.vue';
import { useApi } from '~/composables/api/useApi';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import {
  byDay,
  dayTotal,
  entryText,
  noteLines,
  storyLines,
  type JournalEntry,
  type JournalPage,
  type TaskStory,
} from '~/features/journal/utils/journal';

const entries = ref<JournalEntry[]>([]);
const next = ref<string | null>(null);
const loading = ref(false);
const failed = ref(false);
const saving = ref<string | null>(null);
const opened = ref<string | null>(null);
const story = ref<TaskStory | null>(null);
const days = computed(() => byDay(entries.value));

const dayTitle = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

async function load(to: string | null) {
  if (loading.value) return;
  loading.value = true;
  const { data, error } = await useApi(`/journal${to ? `?to=${to}` : ''}`).get<JournalPage>();
  loading.value = false;
  failed.value = !!error || !Array.isArray(data?.entries);
  if (failed.value || !data) return;
  const known = new Set(entries.value.map((entry) => entry.id));
  entries.value = [...entries.value, ...data.entries.filter((entry) => !known.has(entry.id))];
  next.value = data.next;
}

async function rate(entry: JournalEntry, quality: number | null) {
  saving.value = entry.id;
  const { error } = await useApi(`/journal/sessions/${entry.id}/quality`).patch({ quality });
  saving.value = null;
  failed.value = !!error;
  if (!error) entry.quality = quality;
}

async function toggleStory(entry: JournalEntry) {
  story.value = null;
  if (opened.value === entry.id) {
    opened.value = null;
    return;
  }
  opened.value = entry.id;
  const { data, error } = await useApi(`/journal/tasks/${entry.task!.id}`).get<TaskStory>();
  if (opened.value !== entry.id) return; // abriu outra enquanto esta vinha
  failed.value = !!error;
  if (data && !error) story.value = data;
}

onMounted(() => load(null));
</script>

<style scoped>
.log {
  display: flex;
  flex-direction: column;
  gap: 22px;
  margin-top: 0.4rem;
}
.more {
  align-self: flex-start;
}
.day {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
h4 {
  margin: 0;
  color: var(--evo-heading, #f0d9a4);
  font: 400 1.2rem/1.25 var(--font-guild-title);
}
.hint {
  margin: 0;
  color: var(--evo-muted, #c9bfb6);
  font-size: 0.875rem;
}
ul {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.entry {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  padding: 0.7rem 0.85rem;
  border: 1px solid var(--evo-line, #4d444c);
  border-left: 4px solid #7fae5b;
  border-radius: 6px;
  background: var(--evo-box, #2b2428);
  overflow-wrap: anywhere;
}
.entry.is-confirmed {
  border-left: 4px dashed #b98a55;
}
.note {
  font-size: 0.94rem;
}
.tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem 0.9rem;
}
.tools :deep(.step) {
  border-color: var(--evo-line, #6b5f58);
  background: var(--evo-field, #171214);
  color: var(--evo-ink, #f5ecd6);
}
.tools :deep(.step:hover:not(:disabled)) {
  background: var(--evo-line, #4d444c);
}
.tools :deep(.step.is-on) {
  border-color: var(--evo-accent, #ffe19a);
  background: #e8d2a2;
  color: #2a1a0e;
}
.tools :deep(.step:focus-visible) {
  outline-color: var(--evo-accent, #ffe19a);
}
.story {
  gap: 0.15rem;
  padding: 0.35rem 0 0;
  border-top: 1px solid var(--evo-line, #4d444c);
  font-size: 0.94rem;
}
.link,
.more {
  min-height: 44px;
  border: 0;
  background: none;
  color: var(--evo-accent, #ffe19a);
  font: inherit;
  font-size: 0.94rem;
  text-decoration: underline;
  cursor: pointer;
}
.link:focus-visible,
.more:focus-visible {
  outline: 2px solid var(--evo-accent, #ffe19a);
  outline-offset: 2px;
}
</style>
