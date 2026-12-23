// Os check-ins respondidos sem internet, guardados na cópia que está no aparelho: se o app for reaberto, continuam lá.
import type { PlayerView } from '../api/usePlayerApi';
import type { CharacterSnapshot, Mood } from '../utils/character';
import type { Disposition, SleepReply } from '../utils/dayEnergy';
import type { HeroMood } from '~/features/hero/composables/useHeroAvatar';
import { editRead } from './readCache';
import { withMood, withMorning } from './snapshot';

export const KEPT_NOTICE =
  'Sem conexão: ficou guardado neste aparelho e será enviado quando ela voltar.';

const HERO_MOOD: Record<Mood, HeroMood> = {
  productive: 'produtivo',
  neutral: 'neutro',
  distracted: 'distracao',
};
const moodOf = (hero: HeroMood) =>
  (Object.keys(HERO_MOOD) as Mood[]).find((mood) => HERO_MOOD[mood] === hero)!;

const characterPath = (userId: string) => `/character/${encodeURIComponent(userId)}`;

/** Guarda o humor nas duas cópias que o mostram: a ficha do jogo e o herói. */
export async function rememberMood(userId: string, answer: Mood | HeroMood, at: string): Promise<void> {
  const mood = answer in HERO_MOOD ? (answer as Mood) : moodOf(answer as HeroMood);
  await editRead<CharacterSnapshot>(characterPath(userId), (kept) => withMood(kept, mood, at));
  await editRead<PlayerView>(`/player/${encodeURIComponent(userId)}`, (kept) => ({
    ...kept,
    mood: HERO_MOOD[mood],
    moodAt: at,
  }));
}

export const rememberMorning = (userId: string, sleep: SleepReply, disposition: Disposition) =>
  editRead<CharacterSnapshot>(characterPath(userId), (kept) => withMorning(kept, sleep, disposition));
