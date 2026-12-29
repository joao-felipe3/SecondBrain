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

export function campaignProgressOf(doc: CampaignProgressSource | null): CampaignProgressView {
  if (!doc) return { regions: [], milestones: [] };

  const currentRegion = doc.region ?? 'forest';
  const currentIndex = REGION_ORDER.indexOf(currentRegion);
  if (currentIndex < 0) throw new Error(`Região de campanha inválida: ${currentRegion}`);

  const marks = new Set<Mark>(doc.marks ?? []);
  const started =
    doc.region !== undefined ||
    doc.focusDone > 0 ||
    marks.size > 0 ||
    (doc.endingId !== null && doc.endingId !== undefined) ||
    (doc.camp !== null && doc.camp !== undefined);
  if (!started) return { regions: [], milestones: [] };

  const currentCompleted =
    doc.endingId !== null &&
    doc.endingId !== undefined &&
    (doc.pendingDecision === null || doc.pendingDecision === undefined);
  const regions: CampaignProgressView['regions'] = [
    ...REGION_ORDER.slice(0, currentIndex).map((id) => ({ id, status: 'completed' as const })),
    { id: currentRegion, status: currentCompleted ? 'completed' : 'active' },
  ];
  const forestCompleted = currentIndex > 0 || currentCompleted;
  const storyVersion = doc.version ?? (doc.focusDone > 0 ? 1 : CURRENT_STORY);
  const foundNaraInForest =
    forestCompleted &&
    marks.has('nara') &&
    (storyVersion === 2 || marks.has('atalho') || marks.has('clemencia'));
  const milestones: CampaignMilestoneId[] = [];

  if (
    (forestCompleted && (marks.has('sino') || foundNaraInForest)) ||
    (currentIndex >= 1 && marks.has('badalo-devolvido'))
  ) {
    milestones.push('orvalho-salva');
  }
  if (forestCompleted && marks.has('grolm-livre')) milestones.push('grolm-livre');
  if (
    foundNaraInForest ||
    (currentIndex >= 2 && marks.has('nara-resgatada')) ||
    (currentIndex >= 4 && marks.has('nara-voltou'))
  ) {
    milestones.push('nara-de-volta');
  }

  return { regions, milestones };
}
