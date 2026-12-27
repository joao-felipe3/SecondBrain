import { defineStore } from 'pinia';
import {
  HERO_MOODS,
  HERO_SLOTS,
  itemById,
  xpToNextLevel,
  type HeroEquipped,
  type HeroMood,
  type HeroSlot,
} from '~/features/hero/composables/useHeroAvatar';
import { usePlayerApi, type PlayerView, type XpGain } from '~/composables/api/usePlayerApi';
import { notify } from '~/composables/ui/useNotice';
import { scheduleCharacterRefresh } from '~/composables/useCharacter';
import { KEPT_NOTICE, rememberMood } from '~/composables/offline/answers';
import { sendOrKeep } from '~/composables/offline/outbox';
import { getUserId } from '~/composables/utils/userId';

/** Ganhos que a gamificação já anuncia do jeito dela (missão cumprida, conquista): o herói não repete. */
const ANNOUNCED_ELSEWHERE = new Set(['mission', 'achievement']);

/** A mensagem do servidor num erro do `$fetch` (ex.: "Dá para marcar de novo em 20 min."). */
const serverMessage = (error: unknown): string | null => {
  const data = (error as { data?: { message?: unknown } })?.data;
  const message = Array.isArray(data?.message) ? data?.message[0] : data?.message;
  return typeof message === 'string' && message ? message : null;
};

/**
 * Estado do herói do jogador. A fonte é o servidor (`GET /player/:userId`, fase 6): o XP nasce lá, das tarefas
 * concluídas e dos pomodoros, e o nível sai do XP total. Sem servidor o herói fica com o último valor conhecido e
 * equipar ou fazer check-in continua funcionando só neste navegador.
 *
 *   PlayerAvatar { level, xp, xpForNext, mood, equipped: { arma?, capa?, familiar? } }
 *
 * `xp` é o XP dentro do nível atual; os itens são os `id` do manifesto da arte (hero-avatar.json).
 */
export interface PlayerAvatar {
  level: number;
  xp: number;
  xpForNext: number;
  mood: HeroMood;
  equipped: HeroEquipped;
}

/** As abas da ficha. `corpo` só existe no modo simples, com o jogo desligado. */
export type SheetTab = 'hoje' | 'vitais' | 'jornada' | 'heroi' | 'corpo' | 'alertas';

type DebugQuery = Record<string, unknown>;

const first = (v: unknown): string | undefined =>
  Array.isArray(v)
    ? typeof v[0] === 'string'
      ? v[0]
      : undefined
    : typeof v === 'string'
      ? v
      : undefined;

const gainKey = (g: Pick<XpGain, 'source' | 'sourceId'>) => `${g.source}:${g.sourceId}`;

/** O XP de uma ação chega pelo ouvinte de eventos do servidor, um instante depois da resposta: tenta de novo. */
export const REFRESH_DELAYS_MS = [400, 1200, 2500];

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const localDay = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Texto do aviso de ganho: um ganho mostra o nome; vários, a soma. */
export function gainNotice(gains: Pick<XpGain, 'amount' | 'label'>[]): string | null {
  if (!gains.length) return null;
  const total = gains.reduce((s, g) => s + g.amount, 0);
  if (gains.length === 1) return gains[0]!.label ? `+${total} XP · ${gains[0]!.label}` : `+${total} XP`;
  return `+${total} XP · ${gains.length} conquistas`;
}

// fora do estado: não precisa ser reativo e não deve ir para o devtools/SSR
let debugQuery: DebugQuery | null = null;
let refreshing: Promise<void> | null = null;

export const usePlayerStore = defineStore('player', {
  state: () => ({
    level: 1,
    xp: 0,
    xpForNext: xpToNextLevel(1),
    totalXp: 0,
    mood: 'neutro' as HeroMood,
    moodAt: null as string | null,
    equipped: {} as HeroEquipped,
    /** últimos ganhos vindos do servidor, do mais novo para o mais velho */
    recent: [] as XpGain[],
    /** já leu o servidor ao menos uma vez: a partir daí as mudanças são salvas lá */
    synced: false,
    isSheetOpen: false,
    /** a aba aberta na ficha */
    sheetTab: 'hoje' as SheetTab,
    /** nível do último level up, para a animação tocar uma vez */
    leveledUpTo: null as number | null,
  }),

  getters: {
    /** Fez check-in de humor hoje (dia local)? */
    checkedInToday(state): boolean {
      if (!state.moodAt) return false;
      const at = new Date(state.moodAt);
      return !Number.isNaN(at.getTime()) && localDay(at) === localDay(new Date());
    },
  },

  actions: {
    hydrate(data: Partial<PlayerAvatar & PlayerView>) {
      if (typeof data.level === 'number') this.level = Math.max(1, Math.floor(data.level));
      if (typeof data.xp === 'number') this.xp = Math.max(0, data.xp);
      this.xpForNext = typeof data.xpForNext === 'number' ? data.xpForNext : xpToNextLevel(this.level);
      if (typeof data.totalXp === 'number') this.totalXp = Math.max(0, data.totalXp);
      if (data.mood && HERO_MOODS.includes(data.mood)) this.mood = data.mood;
      if (data.moodAt !== undefined) this.moodAt = data.moodAt;
      if (data.equipped) this.equipped = { ...data.equipped };
      if (Array.isArray(data.recent)) this.recent = data.recent.map((g) => ({ ...g }));
    },

    /**
     * Aplica uma resposta do servidor. Depois da primeira leitura, subir de nível toca a animação e (com
     * `announce`) cada ganho novo vira um aviso.
     */
    applyView(view: PlayerView, announce = false) {
      const wasSynced = this.synced;
      const before = this.level;
      const known = new Set(this.recent.map(gainKey));
      this.hydrate(view);
      this.synced = true;
      if (debugQuery) this.applyDebugQuery(debugQuery);
      if (!wasSynced) return;
      if (this.level > before) this.leveledUpTo = this.level;
      if (!announce) return;
      const fresh = (view.recent ?? []).filter(
        (g) => !known.has(gainKey(g)) && !ANNOUNCED_ELSEWHERE.has(g.source),
      );
      const text = gainNotice(fresh);
      if (text) notify(text, 'success');
      if (this.level > before) notify(`Seu herói subiu para o nível ${this.level}!`, 'success');
    },

    /** Lê o herói do servidor. Falhou (sem servidor)? Fica como está. Devolve se leu. */
    async load(announce = false): Promise<boolean> {
      try {
        this.applyView(await usePlayerApi().view(), announce);
        return true;
      } catch {
        return false;
      }
    },

    /**
     * Depois de concluir uma tarefa ou um pomodoro: lê de novo até o XP novo aparecer (ou desistir) e avisa os
     * ganhos. Chamadas juntas compartilham a mesma espera.
     */
    refreshSoon(): Promise<void> {
      if (refreshing) return refreshing;
      const start = this.totalXp;
      const known = this.recent.map(gainKey).join('|');
      refreshing = (async () => {
        try {
          for (const ms of REFRESH_DELAYS_MS) {
            await sleep(ms);
            if (!(await this.load(true))) return; // sem servidor: não insiste
            if (this.totalXp !== start || this.recent.map(gainKey).join('|') !== known) return;
          }
        } finally {
          refreshing = null;
        }
      })();
      return refreshing;
    },

    /** Soma XP local e sobe de nível quantas vezes couber (sobra vai para o nível seguinte). Só para testes. */
    gainXp(amount: number) {
      if (!(amount > 0)) return;
      this.xp += amount;
      this.totalXp += amount;
      while (this.xp >= this.xpForNext) {
        this.xp -= this.xpForNext;
        this.level += 1;
        this.xpForNext = xpToNextLevel(this.level);
        this.leveledUpTo = this.level;
      }
    },

    /** Muda o equipamento na hora; com servidor, salva e volta atrás se ele recusar. */
    async saveEquipped(changes: Partial<Record<HeroSlot, string | null>>, previous: HeroEquipped) {
      if (!this.synced) return;
      try {
        this.applyView(await usePlayerApi().setEquipped(changes));
      } catch {
        this.equipped = previous;
        notify('Não foi possível guardar o equipamento do herói.', 'error');
      }
    },

    equip(itemId: string): Promise<void> {
      const item = itemById(itemId);
      if (!item) return Promise.resolve();
      const previous = { ...this.equipped };
      this.equipped = { ...this.equipped, [item.slot]: item.id };
      return this.saveEquipped({ [item.slot]: item.id }, previous);
    },

    unequip(slot: (typeof HERO_SLOTS)[number]): Promise<void> {
      const previous = { ...this.equipped };
      this.equipped = { ...this.equipped, [slot]: null };
      return this.saveEquipped({ [slot]: null }, previous);
    },

    setMood(mood: HeroMood) {
      if (HERO_MOODS.includes(mood)) this.mood = mood;
    },

    /**
     * Check-in de humor ("como foi agora?"): o herói muda na hora e o servidor guarda o histórico. Se o servidor
     * recusar, volta ao humor anterior. Devolve se ficou valendo.
     */
    async checkin(mood: HeroMood): Promise<boolean> {
      if (!HERO_MOODS.includes(mood)) return false;
      const previous = { mood: this.mood, moodAt: this.moodAt };
      this.mood = mood;
      const at = new Date().toISOString();
      this.moodAt = at;
      if (!this.synced) return true;
      try {
        const result = await sendOrKeep(() => usePlayerApi().checkin(mood), {
          kind: 'mood',
          method: 'POST',
          path: `/player/${encodeURIComponent(getUserId())}/checkin`,
          body: { mood, at },
          at,
        });
        if (result.kept) {
          await rememberMood(getUserId(), mood, at);
          notify(KEPT_NOTICE, 'info');
        } else this.applyView(result.data);
        // a ficha do jogo (humor, missão do check-in, limite de uma hora) lê o snapshot
        scheduleCharacterRefresh(0);
        return true;
      } catch (error) {
        this.mood = previous.mood;
        this.moodAt = previous.moodAt;
        // no limite de um por hora, o servidor diz quanto falta
        const message = serverMessage(error);
        notify(message ?? 'Não foi possível registrar o check-in agora.', message ? 'info' : 'error');
        return false;
      }
    },

    openSheet(tab: SheetTab = 'hoje') {
      this.sheetTab = tab;
      this.isSheetOpen = true;
    },

    closeSheet() {
      this.isSheetOpen = false;
    },

    clearLevelUp() {
      this.leveledUpTo = null;
    },

    /**
     * Inspeção pela URL, na convenção do `?puppetT=` do saguão:
     * `?heroLevel=12&heroXp=300&heroEquip=arma:espada-curta,capa:manto-azul&heroMood=produtivo&heroSheet=1`
     * Fica lembrada e vale também por cima do que vier do servidor.
     */
    applyDebugQuery(query: DebugQuery) {
      // lembra só o que descreve o herói: reabrir a ficha a cada leitura do servidor seria um bug
      const { heroSheet: _sheet, ...looks } = query;
      if (Object.keys(looks).some((k) => k.startsWith('hero'))) debugQuery = looks;
      const level = Number(first(query.heroLevel));
      if (Number.isFinite(level) && level >= 1) {
        this.level = Math.floor(level);
        this.xpForNext = xpToNextLevel(this.level);
        this.xp = Math.min(this.xp, this.xpForNext - 1);
      }
      const xp = Number(first(query.heroXp));
      if (Number.isFinite(xp) && xp >= 0) this.xp = Math.min(xp, this.xpForNext - 1);
      const equip = first(query.heroEquip);
      if (equip !== undefined) {
        const next: HeroEquipped = {};
        for (const pair of equip.split(',')) {
          const id = pair.split(':').pop()?.trim();
          const item = itemById(id);
          if (item) next[item.slot] = item.id;
        }
        this.equipped = next;
      }
      const mood = first(query.heroMood);
      if (mood && (HERO_MOODS as readonly string[]).includes(mood)) this.mood = mood as HeroMood;
      if (first(query.heroSheet) === '1') this.isSheetOpen = true;
    },
  },
});

/** Volta ao estado de antes de carregar (usado nos testes). */
export function resetPlayerModuleState() {
  debugQuery = null;
  refreshing = null;
}
