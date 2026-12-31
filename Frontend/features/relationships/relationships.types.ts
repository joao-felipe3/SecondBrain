export type PersonRole = 'partner' | 'family' | 'friend' | 'other';
export type NoteOrigin = 'she_told' | 'i_noticed' | 'guess';
export type NoteCategory =
  | 'likes'
  | 'dislikes'
  | 'sizes'
  | 'allergies'
  | 'places'
  | 'dreams'
  | 'concerns'
  | 'support_style'
  | 'inbox'
  | 'general';
export type ThreadKind = 'event' | 'good_news' | 'goal_milestone' | 'next_chat';
export type ThreadStatus = 'open' | 'followed_up' | 'archived';

export interface VaultStatus {
  initialized: boolean;
  unlocked: boolean;
  paused: boolean;
  autoLockMinutes: number;
  discreteNotifications: boolean;
  offDateTreatsEnabled?: boolean;
  biometricEnabled: boolean;
  biometricCredentialId: string | null;
  biometricLabel: string | null;
  dueDiscreteReminderCount: number;
  discreteReminderText: string | null;
}

export interface VaultUnlockResponse {
  vaultToken: string;
  expiresAt: string;
  status: VaultStatus;
}

export interface VaultSetupResponse extends VaultUnlockResponse {
  recoveryCode: string;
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

export interface RelationshipPersonItem {
  id: string;
  role: PersonRole;
  isPrimaryPartner: boolean;
  displayName: string;
  nickname: string;
  essentials: PartnerEssentials;
  circle: PersonCircleMember[];
  goals: PersonGoalItem[];
  notesSummary: string;
  createdAt: string;
  updatedAt: string;
}

export interface RelationshipNoteItem {
  id: string;
  personId: string;
  inInbox: boolean;
  text: string;
  category: NoteCategory;
  origin: NoteOrigin;
  confirmed: boolean;
  observedDate: string;
  lastReviewedAt: string | null;
  previousVersions: Array<{ text: string; updatedAt: string }>;
  needsReview: boolean;
  suggestedCategory: NoteCategory | null;
  suggestedReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RelationshipThreadItem {
  id: string;
  personId: string;
  kind: ThreadKind;
  status: ThreadStatus;
  remindAt: string | null;
  title: string;
  details: string;
  targetDate: string | null;
  followUpDate: string | null;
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

export const NOTE_ORIGIN_LABELS: Record<NoteOrigin, string> = {
  she_told: 'Ela contou',
  i_noticed: 'Eu percebi',
  guess: 'É palpite',
};

export const NOTE_CATEGORY_LABELS: Record<NoteCategory, string> = {
  likes: 'Gostos',
  dislikes: 'Desgostos',
  sizes: 'Tamanhos',
  allergies: 'Alergias',
  places: 'Lugares',
  dreams: 'Sonhos',
  concerns: 'Preocupações',
  support_style: 'Como apoiar',
  inbox: 'Caixa a organizar',
  general: 'Geral',
};

export const THREAD_KIND_LABELS: Record<ThreadKind, string> = {
  event: 'Fio aberto (evento)',
  good_news: 'Boa notícia',
  goal_milestone: 'Marco de objetivo',
  next_chat: 'Para a próxima conversa',
};

export const THREAD_STATUS_LABELS: Record<ThreadStatus, string> = {
  open: 'Em aberto',
  followed_up: 'Já conversei',
  archived: 'Guardado',
};
