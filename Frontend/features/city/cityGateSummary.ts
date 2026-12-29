import type { AdventureView, RegionId } from '~/features/adventure/composables/useAdventure';
import type {
  CampaignMilestoneId,
  CampaignProgressView,
} from '~/features/adventure/composables/useCampaignProgress';
import type { DestinyRun, DestinyStep, ForestMark } from '~/features/hero/composables/destinyMap';
import { REGION_DESTINY } from '~/features/hero/composables/regionDestiny';

const REGION_ORDER: readonly RegionId[] = ['forest', 'mines', 'swamp', 'ruins', 'salao'];
const STORY_WITH_BONDS = 12;
const BRAM_MET_AT = 7;
const GLOIN_MET_AT = 9;
const PIP_MET_AT = 11;
const IVO_MET_AT = 11;

export const CAMPAIGN_MILESTONE_LABELS: Record<CampaignMilestoneId, string> = {
  'orvalho-salva': 'Orvalho salva',
  'grolm-livre': 'Grolm livre',
  'nara-de-volta': 'Nara de volta',
};

export interface GateDestinyContext {
  run: DestinyRun;
  steps?: DestinyStep[];
  title?: string;
  bonds?: { name: string; level: number }[];
}

export function regionIndexOf(id: RegionId | undefined): number {
  const index = id ? REGION_ORDER.indexOf(id) : 0;
  return index >= 0 ? index : 0;
}

/** Calcula o índice da região mais avançada para posicionar o medalhão no Mapa da Campanha. */
export function campaignRegionIndexOf(
  view: AdventureView | null,
  progress: CampaignProgressView | null,
): number {
  if (view?.region) return regionIndexOf(view.region);
  const reached = progress?.regions ?? [];
  if (!reached.length) return 0;
  const active = reached.find((region) => region.status === 'active');
  if (active) return regionIndexOf(active.id);
  return Math.max(...reached.map((region) => regionIndexOf(region.id)));
}

function bondsForGate(data: AdventureView): { name: string; level: number }[] {
  if (data.region && data.region !== 'forest') {
    const { gloin = 0, korga = 0, pip = 0, arquivista = 0, ivo = 0 } = data.bonds;
    const mines = data.region === 'mines';
    const withNara = ['nara', 'nara-resgatada', 'nara-voltou'].some((mark) => data.marks.includes(mark));
    const met = (at: number) => data.focusDone >= at;
    const orc =
      data.region === 'ruins' || data.region === 'salao' || (data.region === 'swamp' && met(PIP_MET_AT));
    const scholars = data.region === 'salao' || (data.region === 'ruins' && met(IVO_MET_AT));
    return [
      { name: 'Bram', level: data.bonds.bram },
      ...(withNara ? [{ name: 'Nara', level: data.bonds.nara }] : []),
      ...(!mines || met(GLOIN_MET_AT) ? [{ name: 'Gloin', level: gloin }] : []),
      ...(orc
        ? [
            { name: 'Korga', level: korga },
            { name: 'Pip', level: pip },
          ]
        : []),
      ...(scholars
        ? [
            { name: 'Arquivista', level: arquivista },
            { name: 'Ivo', level: ivo },
          ]
        : []),
    ];
  }
  if (data.length !== STORY_WITH_BONDS) return [];
  return [
    ...(data.focusDone >= BRAM_MET_AT ? [{ name: 'Bram', level: data.bonds.bram }] : []),
    ...(data.marks.includes('nara') ? [{ name: 'Nara', level: data.bonds.nara }] : []),
  ];
}

export function destinyContextOf(view: AdventureView | null): GateDestinyContext | null {
  if (!view?.ending) return null;
  const { bram, nara } = view.bonds;
  const run: DestinyRun = {
    marks: view.marks as ForestMark[],
    bonds: view.marks.includes('nara') ? { bram, nara } : { bram },
  };
  const region = view.region;
  if (!region || region === 'forest') {
    if (view.length !== STORY_WITH_BONDS) return null;
    return { run, title: view.ending.title };
  }
  return {
    run,
    steps: REGION_DESTINY[region],
    title: view.ending.title,
    bonds: bondsForGate(view),
  };
}
