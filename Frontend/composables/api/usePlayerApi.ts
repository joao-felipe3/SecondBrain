// Herói do jogador no servidor (fase 6): nível, XP, humor e equipamento. O XP é calculado lá, a partir das
// tarefas concluídas e dos pomodoros; aqui só se lê e se mandam o check-in de humor e o equipamento.
import { useApiFetch } from '~/composables/useApiFetch';
import { getUserId } from '~/composables/utils/userId';
import type { HeroMood, HeroSlot } from '~/features/hero/composables/useHeroAvatar';

export type XpSource = 'task' | 'pomodoro';

export interface XpGain {
  source: XpSource;
  sourceId: string;
  amount: number;
  label: string;
  at: string;
}

/** Contrato de `GET /player/:userId` (Backend/src/player/player.service.ts, `PlayerView`). */
export interface PlayerView {
  level: number;
  xp: number;
  xpForNext: number;
  totalXp: number;
  mood: HeroMood;
  moodAt: string | null;
  equipped: Partial<Record<HeroSlot, string>>;
  recent: XpGain[];
}

export const usePlayerApi = () => {
  const base = () => `/player/${encodeURIComponent(getUserId())}`;
  return {
    view: () => useApiFetch().get<PlayerView>(base()),
    checkin: (mood: HeroMood) => useApiFetch().post<PlayerView>(`${base()}/checkin`, { mood }),
    /** texto equipa, `null` tira; slot ausente não muda */
    setEquipped: (changes: Partial<Record<HeroSlot, string | null>>) =>
      useApiFetch().patch<PlayerView>(`${base()}/equipped`, changes),
  };
};
