export const PERSON_ROLES = ['partner', 'family', 'friend', 'other'] as const;
export type PersonRole = (typeof PERSON_ROLES)[number];

export const NOTE_ORIGINS = ['she_told', 'i_noticed', 'guess'] as const;
export type NoteOrigin = (typeof NOTE_ORIGINS)[number];

export const NOTE_CATEGORIES = [
  'likes',
  'dislikes',
  'sizes',
  'allergies',
  'places',
  'dreams',
  'concerns',
  'support_style',
  'inbox',
  'general',
] as const;
export type NoteCategory = (typeof NOTE_CATEGORIES)[number];

export const THREAD_KINDS = ['event', 'good_news', 'goal_milestone', 'next_chat'] as const;
export type ThreadKind = (typeof THREAD_KINDS)[number];

export const THREAD_STATUSES = ['open', 'followed_up', 'archived'] as const;
export type ThreadStatus = (typeof THREAD_STATUSES)[number];

export interface EncryptedEnvelope {
  v: 1;
  iv: string;
  tag: string;
  data: string;
}

export interface WrappedDekEnvelope {
  v: 1;
  salt: string;
  iv: string;
  tag: string;
  data: string;
}

export interface PartnerEssentials {
  sizes: string[];
  allergies: string[];
  favorites: string[];
  supportStyle: string;
}

export interface PersonCircleMember {
  id: string;
  name: string;
  relation: string;
  lastTopic: string;
  updatedAt: string;
}

/** Objetivo dela: sem barra de progresso nem cobrança, porque o objetivo é dela (Item 6). */
export interface PersonGoalItem {
  id: string;
  title: string;
  whyItMatters: string;
  nextMilestone: string;
  milestoneDate: string | null;
  howToSupport: string;
  linkedThreadId: string | null;
  createdAt: string;
}

export interface PersonDecryptedPayload {
  displayName: string;
  nickname: string;
  essentials: PartnerEssentials;
  circle: PersonCircleMember[];
  goals: PersonGoalItem[];
  notesSummary: string;
  /** Intervalo escolhido por pessoa para a sugestão calma "Pensei em você" (Item 35). */
  checkInIntervalDays?: number | null;
  /** Último contato registrado — uso interno apenas; nunca expor contador de atraso à vista. */
  lastContactAt?: string | null;
  /** Último assunto conversado com esta pessoa (Item 35). */
  lastTopic?: string;
}

/** Sugestão calma "Pensei em você" (Item 35): sem contador de dias em atraso à vista. */
export interface ThoughtOfYouSuggestion {
  personId: string;
  displayName: string;
  role: PersonRole;
  lastTopic: string;
  prompt: string;
}

export interface NoteVersionEntry {
  text: string;
  updatedAt: string;
}

export interface NoteDecryptedPayload {
  text: string;
  category: NoteCategory;
  origin: NoteOrigin;
  /** Palpite fica marcado até ser confirmado (Item 2). */
  confirmed: boolean;
  observedDate: string;
  lastReviewedAt: string | null;
  previousVersions: NoteVersionEntry[];
}

export interface ThreadDecryptedPayload {
  title: string;
  details: string;
  targetDate: string | null;
  followUpDate: string | null;
  /** Boas notícias guardadas para um dia em que ela duvide de si (Item 10). */
  savedForHardDays: boolean;
  celebrationNote: string;
  createdAt: string;
}

export interface SafetyResource {
  name: string;
  contact: string;
  note: string;
}

export interface SafetySupportNotice {
  triggered: boolean;
  message: string;
  resources: SafetyResource[];
}
