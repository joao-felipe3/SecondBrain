// O Salão de Crônicas: o Diário, as memórias e o canto do Bardo. Serve à sala pintada (`ChroniclesRoom`) e à tela do
// celular (`PhoneChronicles`).
import { computed, onMounted, ref } from 'vue';
import { toApiError } from '~/composables/api/http';
import { useApiFetch } from '~/composables/useApiFetch';
import {
  useBardSong,
  type BardSong,
  type BardSongLine,
} from '~/features/chronicles/composables/useBardSong';
import { getUserId } from '~/composables/utils/userId';

export interface ChronicleEntryItem {
  _id: string;
  kind: string;
  title: string;
  body: string;
  generationSource: string;
  createdAt?: string;
  periodEnd?: string;
  /** crônica do Bardo: o canto (letra com os tempos) e quantas vezes o Backend pediu ao Lyria */
  metadata?: { song?: { lines: BardSongLine[] }; songAttempts?: number; brainDumpId?: string };
}

const KIND_LABEL: Record<string, string> = {
  victory: 'Vitória',
  epilogue: 'Epílogo',
  relic: 'Relíquia',
  'bard-weekly': 'Canto do Bardo',
  'mentor-note': 'Conselho do Mestre',
  milestone: 'Memória',
};

/** De que é o registro. A nota que nasce da Caixa de Descarga usa o tipo do Mestre no servidor, mas é da pessoa. */
export const kindLabel = (entry: ChronicleEntryItem): string =>
  entry.metadata?.brainDumpId ? 'Sua nota' : (KIND_LABEL[entry.kind] ?? 'Registro');

export const BARD_VERSE =
  'O Bardo canta a sua semana: os reinos, as batalhas vencidas e a chama que você manteve.';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** o Backend pede ao Lyria no máximo 2 vezes por crônica (MAX_SONG_ATTEMPTS) */
const MAX_SONG_ATTEMPTS = 2;

/** recado escrito na folha; `warn` em tinta vermelha */
interface SheetNote {
  text: string;
  warn?: boolean;
}

export function useChronicles() {
  const { get, post } = useApiFetch();
  const entries = ref<ChronicleEntryItem[]>([]);
  /** as memórias vêm à parte: o Diário só traz os registros mais recentes */
  const memories = ref<ChronicleEntryItem[]>([]);
  const generatingBard = ref(false);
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
    return { src: `/chronicles/${userId}/bard/${entry._id}/song`, lines };
  });
  const song = computed(() => devSong.value ?? weeklySong.value);
  const tuning = ref(false);

  /** recusa do Backend (4xx) já vem em português; rede fora ou erro 5xx ficam com o texto da folha */
  function refusalOr(err: unknown, fallback: string): string {
    const e = toApiError(err);
    return e.status >= 400 && e.status < 500 && e.serverMessage ? e.serverMessage : fallback;
  }

  async function loadEntries() {
    const userId = encodeURIComponent(getUserId());
    const res = await get<{ entries: ChronicleEntryItem[] }>(`/chronicles/${userId}`);
    const kept = await get<{ entries: ChronicleEntryItem[] }>(
      `/chronicles/${userId}?kind=milestone&limit=100`,
    ).catch(() => null);
    memories.value = kept?.entries?.filter((e) => e.kind === 'milestone') ?? [];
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

  /** prova do canto, só em desenvolvimento: `?bard_song=canto` lê `public/bard-proof/canto.json`, com `{ src, lines }` */
  async function loadDevSong() {
    if (!import.meta.dev) return;
    const name = new URLSearchParams(window.location.search).get('bard_song');
    if (!name) return;
    try {
      const proof = (await (
        await fetch(`/bard-proof/${encodeURIComponent(name)}.json`)
      ).json()) as BardSong;
      devSong.value = { ...proof, src: new URL(proof.src, window.location.origin).href };
    } catch {
      // sem canto: fica o lacre de compor
    }
  }

  onMounted(() => {
    void loadEntries();
    void loadDevSong();
  });

  return {
    entries,
    memories,
    generatingBard,
    bardNote,
    mouth,
    singing,
    songLine,
    song,
    tuning,
    loadEntries,
    generateBard,
    toggleSong,
  };
}
