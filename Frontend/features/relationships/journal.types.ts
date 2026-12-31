export type ReflectionKind = 'weekly' | 'my_side' | 'after_fight';
export type AgreementStatus = 'active' | 'needs_change' | 'retired';
export type AgreementReviewOutcome = 'works' | 'needs_change' | 'retired';

export interface MomentView {
  id: string;
  personId: string;
  date: string;
  hasPhoto: boolean;
  title: string;
  text: string;
  photoDataUrl: string | null;
  photoCaption: string;
  createdAt: string;
}

export interface ReflectionView {
  id: string;
  personId: string;
  kind: ReflectionKind;
  date: string;
  whatWasGood: string;
  whatSheMentioned: string;
  whatToSayToHer: string;
  reviewedGratitudeIds: string[];
  whatIFeel: string;
  whatINeed: string;
  whatIWantToTalk: string;
  cooledDown: boolean;
  facts: string;
  neutralObserverView: string;
  obstaclesNextTime: string;
  whatToAskHer: string;
  createdAt: string;
}

export interface AgreementView {
  id: string;
  personId: string;
  status: AgreementStatus;
  reviewDate: string | null;
  dueForReview: boolean;
  title: string;
  details: string;
  agreedDate: string;
  lastReviewedAt: string | null;
  lastReviewOutcome: AgreementReviewOutcome | null;
  reviewNote: string;
  createdAt: string;
}

export const REFLECTION_KIND_LABELS: Record<ReflectionKind, string> = {
  weekly: 'Reflexão semanal (3 min)',
  my_side: 'Meu lado',
  after_fight: 'Visão de fora (7 min)',
};

export const AGREEMENT_STATUS_LABELS: Record<AgreementStatus, string> = {
  active: 'Funcionando',
  needs_change: 'Precisa mudar',
  retired: 'Encerrado (não faz mais sentido)',
};
