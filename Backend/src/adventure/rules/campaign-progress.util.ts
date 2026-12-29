import type { Mark, RegionId } from '../adventure.types';
import { CURRENT_STORY } from '../content/forest';
import { REGION_ORDER } from '../content/regions';
import type { AdventureState } from '../schemas/adventure-state.schema';

export type CampaignMilestoneId = 'orvalho-salva' | 'grolm-livre' | 'nara-de-volta';

export interface CampaignProgressView {
  regions: { id: RegionId; status: 'active' | 'completed' }[];
  milestones: CampaignMilestoneId[];
}

export type CampaignProgressSource = Pick<
  AdventureState,
  'region' | 'focusDone' | 'marks' | 'version' | 'endingId' | 'pendingDecision' | 'camp'
>;

function hasStarted(doc: CampaignProgressSource, marks: Set<Mark>): boolean {
  if (doc.region !== undefined || doc.focusDone > 0 || marks.size > 0) return true;
  return (doc.endingId ?? null) !== null || (doc.camp ?? null) !== null;
}

function isCurrentCompleted(doc: CampaignProgressSource): boolean {
  return (doc.endingId ?? null) !== null && (doc.pendingDecision ?? null) === null;
}

function foundNaraInForest(doc: CampaignProgressSource, marks: Set<Mark>): boolean {
  if (!marks.has('nara')) return false;
  const storyVersion = doc.version ?? (doc.focusDone > 0 ? 1 : CURRENT_STORY);
  return storyVersion === 2 || marks.has('atalho') || marks.has('clemencia');
}

function milestonesOf(
  doc: CampaignProgressSource,
  marks: Set<Mark>,
  currentIndex: number,
): CampaignMilestoneId[] {
  const forestCompleted = currentIndex > 0 || isCurrentCompleted(doc);
  const naraInForest = forestCompleted && foundNaraInForest(doc, marks);
  const milestones: CampaignMilestoneId[] = [];

  if (
    (forestCompleted && (marks.has('sino') || naraInForest)) ||
    (currentIndex >= 1 && marks.has('badalo-devolvido'))
  ) {
    milestones.push('orvalho-salva');
  }
  if (forestCompleted && marks.has('grolm-livre')) milestones.push('grolm-livre');
  if (
    naraInForest ||
    (currentIndex >= 2 && marks.has('nara-resgatada')) ||
    (currentIndex >= 4 && marks.has('nara-voltou'))
  ) {
    milestones.push('nara-de-volta');
  }

  return milestones;
}

export function campaignProgressOf(doc: CampaignProgressSource | null): CampaignProgressView {
  if (!doc) return { regions: [], milestones: [] };

  const currentRegion = doc.region ?? 'forest';
  const currentIndex = REGION_ORDER.indexOf(currentRegion);
  if (currentIndex < 0) throw new Error(`Região de campanha inválida: ${currentRegion}`);

  const marks = new Set<Mark>(doc.marks ?? []);
  if (!hasStarted(doc, marks)) return { regions: [], milestones: [] };

  const regions: CampaignProgressView['regions'] = [
    ...REGION_ORDER.slice(0, currentIndex).map((id) => ({ id, status: 'completed' as const })),
    { id: currentRegion, status: isCurrentCompleted(doc) ? 'completed' : 'active' },
  ];

  return { regions, milestones: milestonesOf(doc, marks, currentIndex) };
}
