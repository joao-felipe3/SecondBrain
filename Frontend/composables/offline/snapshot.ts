// A cópia do personagem no aparelho: marcar o que foi respondido sem internet e abrir hoje a cópia de ontem. As contas
// (Energia, XP) continuam sendo do servidor.
import { MOOD_OPTIONS, type CharacterSnapshot, type Mood } from '../utils/character';
import type { DayEnergyView, Disposition, SleepReply } from '../utils/dayEnergy';

export function withMood(snapshot: CharacterSnapshot, mood: Mood, at: string): CharacterSnapshot {
  const label = MOOD_OPTIONS.find((option) => option.value === mood)!.label;
  return { ...snapshot, mood: { value: mood, label, at, today: true, nextInMinutes: 60 } };
}

const NO_MORNING = {
  source: null,
  sleep: null,
  disposition: null,
  level: null,
  durabilityBonus: 0,
  mode: 'normal',
  choice: null,
  factor: 1,
  rested: false,
} satisfies Partial<DayEnergyView>;

/** O nível fica `null`: quem calcula é o servidor. */
export function withMorning(
  snapshot: CharacterSnapshot,
  sleep: SleepReply,
  disposition: Disposition,
): CharacterSnapshot {
  if (!snapshot.dayEnergy) return snapshot;
  const answered = { checkedIn: true, source: 'checkin' as const, sleep, disposition };
  return { ...snapshot, dayEnergy: { ...snapshot.dayEnergy, ...NO_MORNING, ...answered } };
}

const pad = (n: number) => String(n).padStart(2, '0');
const dayOf = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Uma cópia de ontem aberta hoje: os check-ins do dia voltam a ficar por fazer. */
export function snapshotForToday(kept: CharacterSnapshot, now = new Date()): CharacterSnapshot {
  const today = dayOf(now);
  const { mood, dayEnergy } = kept;
  const minutes = mood ? (now.getTime() - new Date(mood.at).getTime()) / 60_000 : 0;
  return {
    ...kept,
    mood: mood && {
      ...mood,
      today: dayOf(new Date(mood.at)) === today,
      nextInMinutes: Math.max(0, Math.ceil(60 - minutes)),
    },
    dayEnergy:
      dayEnergy && dayEnergy.day !== today
        ? { ...dayEnergy, ...NO_MORNING, day: today, checkedIn: false }
        : dayEnergy,
  };
}
