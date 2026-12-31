export type CareItemKind = 'discreet_help' | 'gratitude';
export type CareItemStatus = 'planned' | 'done' | 'archived';
export type HelpOutcome = 'yes' | 'partial' | 'no';

export type GiftKind = 'item' | 'experience';
export type GiftOrigin = 'she_asked' | 'my_idea' | 'ai_suggestion';
export type GiftStatus = 'idea' | 'planned' | 'bought' | 'wrapped' | 'given';

export interface CareItemView {
  id: string;
  personId: string;
  kind: CareItemKind;
  status: CareItemStatus;
  routineCommitmentId: string | null;
  title: string;
  heavyPeriodLabel: string;
  scheduledDate: string | null;
  startMinute: number;
  durationMinutes: number;
  helped: HelpOutcome | null;
  thanked: boolean;
  thankedAt: string | null;
  reflectionNote: string;
  reusedFromId: string | null;
  createdAt: string;
}

export interface StaggeredDateSchedule {
  nextOccurrence: string;
  daysUntil: number;
  alertDates: Array<{ leadDays: number; date: string; label: string }>;
  nextRemindAt: string | null;
}

export interface ImportantDateView {
  id: string;
  personId: string;
  title: string;
  monthDay: string | null;
  exactDate: string | null;
  recurringYearly: boolean;
  leadDays: number[];
  notes: string;
  createdAt: string;
  schedule: StaggeredDateSchedule;
}

export interface GiftTimelinePlan {
  buyByDate: string | null;
  wrapByDate: string | null;
  deliverByDate: string | null;
  deliveryRiskWarning: string | null;
}

export interface GiftView {
  id: string;
  personId: string;
  kind: GiftKind;
  origin: GiftOrigin;
  status: GiftStatus;
  title: string;
  linkedNoteId: string | null;
  linkedNotePreview: string;
  priceBrl: number | null;
  budgetBrl: number | null;
  url: string;
  deliveryLeadDays: number;
  targetDate: string | null;
  occasionTitle: string;
  buyByDate: string | null;
  wrapByDate: string | null;
  deliverByDate: string | null;
  experienceDate: string | null;
  reservationInfo: string;
  validUntil: string | null;
  givenAt: string | null;
  reactionNote: string;
  notes: string;
  createdAt: string;
  timeline: GiftTimelinePlan;
}

export interface OffDateTreatSuggestion {
  enabled: boolean;
  suggestion: {
    sourceKind: 'note' | 'gift';
    sourceId: string;
    title: string;
    hint: string;
  } | null;
}

export const GIFT_ORIGIN_LABELS: Record<GiftOrigin, string> = {
  she_asked: '⭐ Ela pediu',
  my_idea: 'Ideia minha',
  ai_suggestion: 'Sugestão (IA)',
};

export const GIFT_KIND_LABELS: Record<GiftKind, string> = {
  item: 'Presente físico',
  experience: 'Presente-experiência',
};

export const GIFT_STATUS_LABELS: Record<GiftStatus, string> = {
  idea: 'Ideia',
  planned: 'Planejado',
  bought: 'Comprado',
  wrapped: 'Embrulhado',
  given: 'Entregue',
};

export const HELP_OUTCOME_LABELS: Record<HelpOutcome, string> = {
  yes: 'Ajudou bastante',
  partial: 'Ajudou em parte',
  no: 'Não funcionou bem',
};
