/**
 * Canto do Bardo (Lyria): a letra, o pedido de música e a leitura dos tempos de cada verso. Sem estado, para testar.
 */

/** Um verso cantado, com início e fim em segundos no trecho de áudio. */
export interface BardSongLine {
  start: number;
  end: number;
  text: string;
}

/** Os versos que o Bardo canta: 2 de estrofe e 2 de refrão (o trecho tem 30 s). */
export const BARD_LYRIC_LINES = 4;
export const BARD_LYRIC_MAX_CHARS = 60;

const UNITS = [
  'zero',
  'um',
  'dois',
  'três',
  'quatro',
  'cinco',
  'seis',
  'sete',
  'oito',
  'nove',
  'dez',
  'onze',
  'doze',
  'treze',
  'quatorze',
  'quinze',
  'dezesseis',
  'dezessete',
  'dezoito',
  'dezenove',
];
const TENS = [
  '',
  '',
  'vinte',
  'trinta',
  'quarenta',
  'cinquenta',
  'sessenta',
  'setenta',
  'oitenta',
  'noventa',
];

/** Número por extenso para cantar ("nove dias", "duas batalhas"); de 100 em diante fica em algarismos. */
export function numberWords(n: number, feminine = false): string {
  if (!Number.isInteger(n) || n < 0 || n > 99) return String(n);
  const unit = (u: number) => (feminine && u === 1 ? 'uma' : feminine && u === 2 ? 'duas' : UNITS[u]);
  if (n < 20) return unit(n);
  const t = TENS[Math.floor(n / 10)];
  return n % 10 ? `${t} e ${unit(n % 10)}` : t;
}

/**
 * Letra montada aqui, sem IA: quando o modelo de texto falhou ou a crônica é anterior ao canto.
 * Rima em pares (AABB), no ritmo da balada.
 */
export function localBardLyrics(streakDays: number, victoriesCount: number): string[] {
  const road =
    streakDays > 1
      ? `${numberWords(streakDays)} dias de estrada e o herói não parou.`
      : 'um passo de cada vez e o herói recomeçou.';
  const battles =
    victoriesCount > 1
      ? `${numberWords(victoriesCount, true)} batalhas vencidas e um reino que cresceu!`
      : victoriesCount === 1
        ? 'uma batalha vencida e um reino que cresceu!'
        : 'cada passo pequeno é um reino que cresceu!';
  return [
    'Na guilda acesa a chama não se apagou,',
    road,
    'Canta, alaúde, a semana que venceu:',
    battles,
  ];
}

/** A letra que a IA mandou serve se tiver os 4 versos, curtos o bastante para caber em 30 s. */
export function usableLyrics(lines: unknown): string[] | null {
  if (!Array.isArray(lines) || lines.length !== BARD_LYRIC_LINES) return null;
  const clean = lines.map((l) => (typeof l === 'string' ? l.replace(/\s+/g, ' ').trim() : ''));
  return clean.every((l) => l.length > 0 && l.length <= BARD_LYRIC_MAX_CHARS) ? clean : null;
}

/**
 * O pedido ao Lyria. A voz masculina vem dita mais de uma vez: na prova, "a young male bard" sozinho saiu com voz
 * feminina. Lá menor a ~100 bpm, como o alaúde de fundo do Salão (a música da marionete), para o canto não
 * destoar quando entra.
 */
export function buildBardSongPrompt(lyrics: string[]): string {
  const [v1, v2, c1, c2] = lyrics;
  return [
    'Male vocals. A 30-second medieval tavern ballad sung by ONE MAN: a young male bard with a warm, clear',
    'tenor voice (a man singing, chest voice), solo, in Brazilian Portuguese, with clear diction.',
    'No female voice, no choir, no backing vocals, no harmonies by other singers.',
    'Accompaniment: only a fingerpicked lute, in A minor, about 100 BPM. No drums, no other instruments.',
    'Mood: joyful and a little epic, like a storyteller by the fireplace of a guild hall.',
    '',
    'He sings exactly these lyrics, in Brazilian Portuguese:',
    '',
    '[Verse]',
    v1,
    v2,
    '',
    '[Chorus]',
    c1,
    c2,
  ].join('\n');
}

/** Sem os tempos do Lyria: os versos espalhados por igual entre 2 s e 27 s do trecho. */
export function evenLines(lyrics: string[], from = 2, to = 27): BardSongLine[] {
  const step = (to - from) / Math.max(1, lyrics.length);
  return lyrics.map((text, i) => ({
    start: Math.round((from + i * step) * 10) / 10,
    end: Math.round((from + (i + 1) * step) * 10) / 10,
    text,
  }));
}

/** Letra do Lyria: uma linha por verso, `[início:fim] texto` (segundos). Linhas sem tempo ficam de fora. */
export function parseTimedLyrics(text: string): BardSongLine[] {
  const lines: BardSongLine[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const m = /^\s*\[(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)\]\s*(.*)$/.exec(raw);
    if (!m) continue;
    const start = Number(m[1]);
    const end = Number(m[2]);
    if (end > start) lines.push({ start, end, text: m[3].trim() });
  }
  return lines;
}
