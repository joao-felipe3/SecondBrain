// Tipos e leituras do snapshot do personagem (`GET /character/:userId`, Fase 6). O contrato é versionado
// (`schemaVersion`); campos que o cliente não conhece passam sem quebrar nada.

import type { StressLevel } from './vitals';
import type { DayEnergyView } from './dayEnergy';

export type GameStatus = 'active' | 'paused' | 'disabled';

/** Check-in manual: como está o dia. */
export type Mood = 'productive' | 'neutral' | 'distracted';

export interface MoodView {
  value: Mood;
  label: string;
  at: string;
  /** Marcado hoje (dia local)? */
  today: boolean;
  /** Minutos até poder marcar de novo. */
  nextInMinutes: number;
}

/** As três opções do check-in, na ordem em que aparecem. */
export const MOOD_OPTIONS: ReadonlyArray<{ value: Mood; label: string; hint: string }> = [
  { value: 'productive', label: 'Produtivo', hint: 'O dia está rendendo' },
  { value: 'neutral', label: 'Neutro', hint: 'Nem bem, nem mal' },
  { value: 'distracted', label: 'Distraído', hint: 'Difícil manter o foco' },
];

/** O que caiu ao concluir uma missão difícil ou de marco. */
export interface LootDropView {
  id: string;
  rarity: 'comum' | 'incomum' | 'raro' | 'epico' | 'lendario';
  kind: 'item' | 'coins' | 'xp';
  itemId: string | null;
  coins: number;
  xp: number;
  taskName: string;
  /** butim de uma ação de mitigação de risco */
  prevention?: boolean;
  at: string | null;
}

export interface CharacterSnapshot {
  schemaVersion: number;
  rulesVersion: number;
  userId: string;
  status: GameStatus;
  level: number;
  xp: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  xpToNext: number;
  coins: number;
  hp: number;
  maxHp: number;
  mood: MoodView | null;
  streak: StreakView | null;
  achievements: AchievementView[];
  missions?: { daily: MissionView[]; weekly: MissionView[] } | null;
  smallWins?: SmallWinsView | null;
  /** Itens do herói que já caíram como butim de missão. */
  lootItems?: string[];
  /** Últimos butins, do mais novo para o mais velho (o cliente anuncia os que ainda não viu). */
  lootDrops?: LootDropView[];
  modifiers: string[];
  /** Transparência da sorte: a faixa ligada, ou `null`. */
  variableRewards?: { tier: string; label: string; chance: number; bonus: number } | null;
  /** Aviso de ruído (só quando o usuário ligou). */
  noise?: {
    trivialsToday: number;
    warning: boolean;
    suggestion: { id: string; name: string } | null;
  } | null;
  /** O último ganho (para comemorar um bônus surpresa). */
  lastReward?: {
    key: string;
    kind: string;
    deltas: { xp: number; coins: number; hp: number };
    explanation: string[];
    modifiers: string[];
    at: string;
  } | null;
  energy: number | null;
  sanity: number | null;
  /** Último Recuo ao Acampamento (Roguelite). */
  retreatAt?: string | null;
  class?: CharacterClassView | null;
  /** Energia do dia (Fase 14): leitura da manhã, modo e capacidade. */
  dayEnergy?: DayEnergyView | null;
  /** Check-in de estresse do período atual; `null` enquanto dá para responder. */
  stress?: { level: StressLevel; nextHour: number } | null;
  buffs?: string[];
  updatedAt: string | null;
  [key: string]: unknown;
}

export type CharacterClassId = 'adventurer' | 'mage' | 'rogue' | 'guardian';

export interface CharacterClassView {
  id: CharacterClassId;
  name: string;
  title: string;
  description: string;
  canSwitchToday: boolean;
  energyFallback?: boolean;
  energySource?: 'manual' | 'health';
}

export const CHARACTER_CLASS_CATALOG: readonly Omit<
  CharacterClassView,
  'canSwitchToday' | 'energyFallback' | 'energySource'
>[] = [
  {
    id: 'adventurer',
    name: 'Aventureiro',
    title: 'Versátil da Guilda',
    description:
      'Equilíbrio entre foco, agilidade e consistência, sem penalidades extras, com +5% de XP em toda tarefa que não seja de manutenção.',
  },
  {
    id: 'mage',
    name: 'Mago',
    title: 'Arcanista do Deep Work',
    description:
      'Entra em Flow State mais cedo (12 min) e +15% XP em missões profundas/Maker; perde mais Sanidade ao interromper.',
  },
  {
    id: 'rogue',
    name: 'Ladino',
    title: 'Batedor das Âncoras',
    description:
      'Mais DPS no aquecimento, janela do Combo X2 estendida (45 min) e +15% XP/moedas em Sprints e Âncoras.',
  },
  {
    id: 'guardian',
    name: 'Guardião',
    title: 'Sentinela da Base',
    description:
      'Reduz REGEN dos Bosses em 30%, sofre pouca perda de Sanidade e ganha +15% XP com base firme ou prevenção.',
  },
];

/** Streak diário (fonte única no servidor) com os congelamentos do mês. */
export interface StreakView {
  current: number;
  best: number;
  /** Já houve ação hoje? */
  today: boolean;
  freezesPerMonth: number;
  freezesLeft: number;
}

export interface MissionView {
  id: string;
  title: string;
  period: 'day' | 'week';
  current: number;
  target: number;
  done: boolean;
  xp: number;
  coins: number;
}

export interface AchievementView {
  id: string;
  name: string;
  description: string;
  unlocked: boolean;
  at: string | null;
  current: number;
  target: number;
}

export interface SmallWinsView {
  active: boolean;
  until: string | null;
  offered: boolean;
  durations: number[];
}

/** Um lançamento do razão, como a API devolve (para "por que ganhei isso"). */
export interface LedgerEntryView {
  _id?: string;
  kind: string;
  deltas: { xp: number; coins: number; hp: number };
  explanation: string[];
  modifiers?: string[];
  /** De onde veio: o id da tarefa, da missão ou da conquista. */
  source?: { event?: string; refId?: string };
  /** O foco e o trabalho sem cronômetro guardam aqui a tarefa. */
  meta?: { taskId?: string | null };
  dayKey: string;
  occurredAt: string;
  createdAt?: string;
}

/** Quanto da barra de XP do nível atual está cheio (0 a 100). */
export function levelPercent(
  snapshot: Pick<CharacterSnapshot, 'xpIntoLevel' | 'xpForNextLevel'> | null,
) {
  if (!snapshot || !(snapshot.xpForNextLevel > 0)) return 0;
  const pct = (snapshot.xpIntoLevel / snapshot.xpForNextLevel) * 100;
  return Math.min(100, Math.max(0, Math.round(pct)));
}

/** Quanto do HP está cheio (0 a 100). */
export function hpPercent(snapshot: Pick<CharacterSnapshot, 'hp' | 'maxHp'> | null) {
  if (!snapshot || !(snapshot.maxHp > 0)) return 0;
  return Math.min(100, Math.max(0, Math.round((snapshot.hp / snapshot.maxHp) * 100)));
}

/** Ferimento do retrato do herói, nos mesmos cortes da barra de Vida (baixa e crítica). */
export type HeroWound = 'none' | 'bruised' | 'wounded';

export const WOUND_LABELS: Record<HeroWound, string> = {
  none: '',
  bruised: 'Machucado',
  wounded: 'Ferido',
};

/** Só com o jogo ativo. O Modo Gentil para no machucado: ele não usa a Vida para pressionar. */
export function woundOf(
  snapshot: Pick<CharacterSnapshot, 'status' | 'hp' | 'maxHp'> | null,
  gentle = false,
): HeroWound {
  if (snapshot?.status !== 'active' || !(snapshot.maxHp > 0)) return 'none';
  const percent = hpPercent(snapshot);
  if (percent >= 50) return 'none';
  return percent < 25 && !gentle ? 'wounded' : 'bruised';
}

/** Energia abaixo disto cansa o herói: o mesmo corte da "Névoa Mental" no servidor. */
const TIRED_BELOW = 40;

/** Cansado: Energia baixa agora, já com o que as missões de hoje gastaram. Só com o jogo ativo. */
export function isTired(snapshot: Pick<CharacterSnapshot, 'status' | 'energy'> | null): boolean {
  if (snapshot?.status !== 'active') return false;
  return typeof snapshot.energy === 'number' && snapshot.energy < TIRED_BELOW;
}

export const STATUS_LABELS: Record<GameStatus, string> = {
  active: 'Em jornada',
  paused: 'Jogo pausado',
  disabled: 'Jogo desligado',
};

/** Estado do personagem na ficha (item 3): o check-in de hoje, ou "descansado" sem ele. */
export function characterState(snapshot: Pick<CharacterSnapshot, 'mood' | 'hp' | 'maxHp'> | null) {
  const mood = snapshot?.mood?.today ? snapshot.mood.value : null;
  const tired = snapshot ? hpPercent(snapshot) < 40 : false;
  if (mood === 'productive')
    return { key: 'focused', label: 'Em ritmo de batalha', seal: 'green' } as const;
  if (mood === 'distracted') return { key: 'scattered', label: 'Disperso', seal: 'red' } as const;
  if (tired) return { key: 'tired', label: 'Cansado', seal: 'red' } as const;
  if (mood === 'neutral') return { key: 'steady', label: 'Firme', seal: 'gold' } as const;
  return { key: 'rested', label: 'Sem check-in hoje', seal: 'gold' } as const;
}

/** O último ganho teve bônus surpresa? Devolve a linha da explicação, ou `null`. */
export function surpriseBonusLine(
  snapshot: Pick<CharacterSnapshot, 'lastReward'> | null,
): string | null {
  const last = snapshot?.lastReward;
  if (!last?.modifiers?.some((m) => m.startsWith('variable-reward'))) return null;
  return last.explanation.find((line) => line.startsWith('Bônus surpresa')) ?? 'Bônus surpresa!';
}

/** Títulos curtos para a folha do balcão do saguão (cabe pouca escrita na folha pintada). */
const MISSION_SHORT_TITLES: Record<string, string> = {
  'd-tasks-3': '3 tarefas',
  'd-hard-1': 'Tarefa difícil',
  'd-focus-2': '2 focos',
  'd-deep-1': 'Foco profundo',
  'd-check-in': 'Check-in',
  's-task-1': '1 tarefa',
  's-focus-1': '1 foco',
  's-check-in': 'Check-in',
};

/**
 * Título curto de uma missão: o do catálogo acima, ou o título sem o verbo do começo ("Concluir 3 tarefas" vira
 * "3 tarefas"), para missões novas que ainda não estão na lista.
 */
export function missionShortTitle(mission: Pick<MissionView, 'id' | 'title'>): string {
  const known = MISSION_SHORT_TITLES[mission.id];
  if (known) return known;
  const rest = mission.title
    .replace(/^(concluir|fazer|marcar)\s+(o\s+|a\s+)?/i, '')
    .replace(/,.*$/, '')
    .trim();
  return rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : mission.title;
}

/** Missões que ficaram cumpridas entre dois snapshots (para o aviso). */
export function newlyDoneMissions(
  previous: Pick<CharacterSnapshot, 'missions'> | null,
  next: Pick<CharacterSnapshot, 'missions'> | null,
): MissionView[] {
  const all = (s: Pick<CharacterSnapshot, 'missions'> | null) => [
    ...(s?.missions?.daily ?? []),
    ...(s?.missions?.weekly ?? []),
  ];
  const before = new Map(all(previous).map((m) => [`${m.period}:${m.id}`, m.done]));
  return all(next).filter((m) => m.done && before.get(`${m.period}:${m.id}`) === false);
}

/** Conquistas desbloqueadas entre dois snapshots. */
export function newlyUnlocked(
  previous: Pick<CharacterSnapshot, 'achievements'> | null,
  next: Pick<CharacterSnapshot, 'achievements'> | null,
): AchievementView[] {
  const before = new Set((previous?.achievements ?? []).filter((a) => a.unlocked).map((a) => a.id));
  if (!previous?.achievements?.length) return [];
  return (next?.achievements ?? []).filter((a) => a.unlocked && !before.has(a.id));
}

/** "até 07/12, 10:00" a partir de um ISO, no fuso do navegador. */
export function untilLabel(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `até ${pad(date.getDate())}/${pad(date.getMonth() + 1)}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** "+12 XP · +2 moedas · −5 HP", só com o que mudou. */
export function deltaLabel(deltas: { xp?: number; coins?: number; hp?: number } | null | undefined) {
  const parts: string[] = [];
  const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
  if (deltas?.xp) parts.push(`${signed(deltas.xp)} XP`);
  if (deltas?.coins)
    parts.push(`${signed(deltas.coins)} ${Math.abs(deltas.coins) === 1 ? 'moeda' : 'moedas'}`);
  if (deltas?.hp) parts.push(`${signed(deltas.hp)} HP`);
  return parts.join(' · ');
}

/**
 * Falas do NPC do saguão a partir do snapshot (Fase 6): o estado do jogo, o nível, a vida e o check-in do dia. Vazio
 * com o jogo desligado ou sem snapshot (aí o NPC fica só com as falas de sempre).
 */
export function npcLines(snapshot: CharacterSnapshot | null): string[] {
  if (!snapshot || snapshot.status === 'disabled') return [];
  if (snapshot.status === 'paused') {
    return ['O jogo está pausado. Descanse, aventureiro: nada se perde enquanto isso.'];
  }
  const lines: string[] = [];
  const mood = snapshot.mood?.today ? snapshot.mood.value : null;
  if (mood === 'productive')
    lines.push('Que ritmo! Hoje você está imparável. Aproveite para encarar a missão mais difícil.');
  else if (mood === 'distracted')
    lines.push('Dia disperso? Escolha uma missão pequena e comece em 2 minutos. O resto vem.');
  else if (mood === 'neutral') lines.push('Um dia firme vale ouro. Um passo de cada vez, aventureiro.');
  else lines.push('Bem-vindo à guilda, aventureiro. O mural tem as missões de hoje.');

  if (woundOf(snapshot) !== 'none') {
    lines.push('Você está machucado... Concluir uma tarefa ou um foco devolve um pouco de vida.');
  }
  lines.push(`Nível ${snapshot.level}! Faltam ${snapshot.xpToNext} XP para o próximo.`);
  return lines;
}
