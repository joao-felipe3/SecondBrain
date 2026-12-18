<template>
  <main class="chronicles-room">
    <!-- no computador o palco tem o tamanho da pintura: o texto fica preso às folhas pintadas nela -->
    <div class="chronicles-stage">
      <ChroniclesFlames />
      <ChroniclesLife :mouth="mouth" :singing="singing" />
      <header class="chronicles-header">
        <h1><span>Salão de</span> <span>Crônicas</span></h1>
        <p>Pergaminhos de vitórias, cantos do Bardo e conselhos do Mestre à luz de vela.</p>
      </header>

      <div class="chronicles-grid">
        <section class="sheet sheet--pinned sheet--diary" aria-label="Diário de Aventuras">
          <h2>Diário de Aventuras</h2>
          <p v-if="!entries.length" class="sheet-note">As páginas ainda estão em branco.</p>
          <ul v-else class="entries-list">
            <li v-for="entry in entries" :key="entry._id" class="entry">
              <div class="entry-meta">
                {{ KIND_LABEL[entry.kind] ?? 'Registro'
                }}<span v-if="entry.generationSource === 'ai'"> · escrito por IA</span>
              </div>
              <strong>{{ entry.title }}</strong>
              <p>{{ entry.body }}</p>
            </li>
          </ul>
        </section>

        <section class="sheet sheet--scroll sheet--bard" aria-label="Crônica do Bardo">
          <h2>Crônica do Bardo</h2>
          <!-- o recado do Bardo toma o lugar do verso: a folha não tem espaço sob o lacre -->
          <p class="bard-verse" :class="{ 'is-warning': bardNote?.warn && !singing }" role="status">
            {{ singing && songLine ? songLine.text : (bardNote?.text ?? BARD_VERSE) }}
          </p>
          <!-- com o canto da semana pronto, o lacre toca o canto (compor de novo só na semana seguinte) -->
          <WaxSealButton
            v-if="song"
            emblem="note"
            :label="singing ? 'Parar o canto' : 'Ouvir o canto'"
            busy-label="Afinando…"
            :busy="tuning"
            @click="toggleSong"
          />
          <WaxSealButton
            v-else
            emblem="note"
            label="Compor crônica"
            busy-label="Compondo…"
            :busy="generatingBard"
            @click="generateBard"
          />
        </section>

        <section class="sheet sheet--pinned sheet--mentor" aria-label="Cena com o Mestre">
          <h2>Cena com o Mestre</h2>
          <p class="sheet-note" :class="{ 'is-warning': mentorNote?.warn }" role="status">
            {{ mentorNote?.text ?? 'uma conversa por semana' }}
          </p>
          <label class="ink-field">
            <span>O que aprendeu esta semana?</span>
            <textarea
              ref="learnedField"
              v-model="learned"
              rows="2"
              :aria-invalid="missing.learned || undefined"
            />
          </label>
          <label class="ink-field">
            <span>O que ajustar?</span>
            <textarea
              ref="adjustmentField"
              v-model="adjustment"
              rows="2"
              :aria-invalid="missing.adjustment || undefined"
            />
          </label>
          <label class="ink-field">
            <span>Foco do Plano do Dia</span>
            <select v-model="weightPreset">
              <option value="keep">Manter pesos atuais</option>
              <option value="balanced">Equilibrado (100/100/100)</option>
              <option value="deadline">Priorizar Prazos</option>
              <option value="deep-work">Priorizar Deep Work / Ondas</option>
            </select>
          </label>
          <WaxSealButton
            emblem="quill"
            label="Registrar conselho"
            busy-label="Registrando…"
            :busy="savingMentor"
            @click="saveMentorScene"
          />
        </section>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { apiUrl, toApiError } from '~/composables/api/http';
import { useApiFetch } from '~/composables/useApiFetch';
import ChroniclesFlames from '~/features/chronicles/components/ChroniclesFlames.vue';
import ChroniclesLife from '~/features/chronicles/components/ChroniclesLife.vue';
import {
  useBardSong,
  type BardSong,
  type BardSongLine,
} from '~/features/chronicles/composables/useBardSong';
import WaxSealButton from '~/features/chronicles/components/WaxSealButton.vue';
import { getUserId } from '~/composables/utils/userId';

interface ChronicleEntryItem {
  _id: string;
  kind: string;
  title: string;
  body: string;
  generationSource: string;
  createdAt?: string;
  periodEnd?: string;
  /** crônica do Bardo: o canto (letra com os tempos) e quantas vezes o Backend pediu ao Lyria */
  metadata?: { song?: { lines: BardSongLine[] }; songAttempts?: number };
}

const KIND_LABEL: Record<string, string> = {
  victory: 'Vitória',
  epilogue: 'Epílogo',
  relic: 'Relíquia',
  'bard-weekly': 'Canto do Bardo',
  'mentor-note': 'Conselho do Mestre',
};

const BARD_VERSE =
  'O Bardo canta a sua semana: os reinos, as batalhas vencidas e a chama que você manteve.';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** o Backend pede ao Lyria no máximo 2 vezes por crônica (MAX_SONG_ATTEMPTS) */
const MAX_SONG_ATTEMPTS = 2;

/** recado escrito na folha; `warn` em tinta vermelha */
interface SheetNote {
  text: string;
  warn?: boolean;
}

const { get, post } = useApiFetch();
const entries = ref<ChronicleEntryItem[]>([]);
const generatingBard = ref(false);
const savingMentor = ref(false);
const learned = ref('');
const adjustment = ref('');
const weightPreset = ref<'keep' | 'balanced' | 'deadline' | 'deep-work'>('keep');
const bardNote = ref<SheetNote | null>(null);
const { mouth, playing: singing, line: songLine, play: playSong, stop: stopSong } = useBardSong();
/** `?bard_song=` (só em desenvolvimento): inspeção sem gastar um canto */
const devSong = ref<BardSong | null>(null);
/** o canto da crônica do Bardo desta semana, se ele já cantou */
const weeklySong = computed<BardSong | null>(() => {
  const entry = entries.value.find((e) => e.kind === 'bard-weekly');
  const lines = entry?.metadata?.song?.lines;
  if (!entry || !lines || !entry.createdAt) return null;
  if (Date.now() - new Date(entry.createdAt).getTime() > WEEK_MS) return null;
  const userId = encodeURIComponent(getUserId());
  return { src: apiUrl(`/chronicles/${userId}/bard/${entry._id}/song`), lines };
});
const song = computed(() => devSong.value ?? weeklySong.value);
const tuning = ref(false);
const mentorNote = ref<SheetNote | null>(null);
const learnedField = ref<HTMLTextAreaElement | null>(null);
const adjustmentField = ref<HTMLTextAreaElement | null>(null);
/** só marca o campo vazio depois de uma tentativa de selar */
const triedMentor = ref(false);
const missing = computed(() => ({
  learned: triedMentor.value && !learned.value.trim(),
  adjustment: triedMentor.value && !adjustment.value.trim(),
}));

/** recusa do Backend (4xx) já vem em português; rede fora ou erro 5xx ficam com o texto da folha */
function refusalOr(err: unknown, fallback: string): string {
  const e = toApiError(err);
  return e.status >= 400 && e.status < 500 && e.serverMessage ? e.serverMessage : fallback;
}

// o aviso vermelho some quando as duas respostas estão escritas
watch([learned, adjustment], () => {
  if (mentorNote.value?.warn && !missing.value.learned && !missing.value.adjustment) {
    mentorNote.value = null;
  }
});

async function loadEntries() {
  const userId = encodeURIComponent(getUserId());
  const res = await get<{ entries: ChronicleEntryItem[] }>(`/chronicles/${userId}`);
  if (res?.entries) {
    entries.value = res.entries;
    const latest = res.entries[0];
    const latestKey = latest?._id || latest?.createdAt || latest?.periodEnd || '';
    if (latestKey && typeof localStorage !== 'undefined') {
      localStorage.setItem('chronicles-last-seen', latestKey);
    }
  }
}

/** o Backend faz um canto por semana: pedir de novo devolve o mesmo */
function bardNoteFor(entry: ChronicleEntryItem | undefined, known: Set<string>): SheetNote {
  const sung = Boolean(entry?.metadata?.song);
  if (entry?._id && known.has(entry._id)) {
    if (sung) return { text: 'O Bardo cantou a crônica desta semana: toque o lacre para ouvir.' };
    const attempts = entry.metadata?.songAttempts ?? 0;
    if (attempts > 0 && attempts < MAX_SONG_ATTEMPTS) {
      return {
        text: 'O Bardo escreveu a crônica desta semana, mas a voz falhou. Tente de novo mais tarde.',
      };
    }
    const since = entry.createdAt ? Date.now() - new Date(entry.createdAt).getTime() : 0;
    const days = Math.max(1, Math.ceil((WEEK_MS - since) / (24 * 60 * 60 * 1000)));
    const when = days === 1 ? 'amanhã' : `em ${days} dias`;
    return {
      text: `O Bardo já escreveu a crônica desta semana: está no Diário. A próxima sai ${when}.`,
    };
  }
  if (sung) return { text: 'O Bardo compôs o canto da semana: toque o lacre para ouvir.' };
  if (entry?.generationSource === 'local') {
    return { text: 'A inspiração faltou e o Bardo improvisou versos simples: estão no Diário.' };
  }
  return { text: 'O Bardo escreveu a crônica da semana, mas o canto não saiu: está no Diário.' };
}

async function generateBard() {
  generatingBard.value = true;
  bardNote.value = null;
  const known = new Set(entries.value.map((e) => e._id));
  try {
    const userId = encodeURIComponent(getUserId());
    const entry = await post<ChronicleEntryItem>(`/chronicles/${userId}/bard/generate`);
    bardNote.value = bardNoteFor(entry, known);
    await loadEntries().catch(() => undefined);
  } catch (err: unknown) {
    bardNote.value = {
      text: refusalOr(err, 'O Bardo não conseguiu compor agora. Tente de novo mais tarde.'),
      warn: true,
    };
  } finally {
    generatingBard.value = false;
  }
}

async function saveMentorScene() {
  triedMentor.value = true;
  const { learned: noLearned, adjustment: noAdjustment } = missing.value;
  if (noLearned || noAdjustment) {
    mentorNote.value = {
      text:
        noLearned && noAdjustment
          ? 'Escreva o que aprendeu e o que ajustar antes de selar.'
          : noLearned
            ? 'Falta escrever o que aprendeu.'
            : 'Falta escrever o que ajustar.',
      warn: true,
    };
    (noLearned ? learnedField : adjustmentField).value?.focus();
    return;
  }
  savingMentor.value = true;
  mentorNote.value = null;
  try {
    const userId = encodeURIComponent(getUserId());
    await post(`/chronicles/${userId}/mentor-scene`, {
      learned: learned.value,
      adjustment: adjustment.value,
      weightPreset: weightPreset.value,
    });
    learned.value = '';
    adjustment.value = '';
    triedMentor.value = false;
    mentorNote.value = { text: 'Conselho registrado e pesos ajustados.' };
    await loadEntries().catch(() => undefined);
  } catch (err: unknown) {
    mentorNote.value = {
      text: refusalOr(err, 'O Mestre não pôde registrar agora. Tente de novo mais tarde.'),
      warn: true,
    };
  } finally {
    savingMentor.value = false;
  }
}

async function toggleSong() {
  if (!song.value) return;
  if (singing.value) {
    stopSong();
    return;
  }
  tuning.value = true;
  try {
    await playSong(song.value);
  } catch {
    bardNote.value = { text: 'O alaúde desafinou: não deu para tocar o canto agora.', warn: true };
  } finally {
    tuning.value = false;
  }
}

/** prova do canto, só em desenvolvimento: `?bard_song=/caminho/canto.json` com `{ src, lines }` */
async function loadDevSong() {
  if (!import.meta.dev) return;
  const path = new URLSearchParams(window.location.search).get('bard_song');
  if (!path) return;
  try {
    devSong.value = (await (await fetch(path)).json()) as BardSong;
  } catch {
    // sem canto: fica o lacre de compor
  }
}

onMounted(() => {
  void loadEntries();
  void loadDevSong();
});
</script>

<style scoped src="~/features/chronicles/chronicles-room.css"></style>
