import type { CampaignState, RegionContent, RegionId } from '../adventure.types';
import { forestOf } from './forest';
import { MINES } from './mines.content';
import { RUINS } from './ruins.content';
import { SWAMP } from './swamp.content';

/** as regiões na ordem da campanha; terminar uma abre a seguinte */
export const REGION_ORDER: RegionId[] = ['forest', 'mines', 'swamp', 'ruins'];

export function contentOf(state: Pick<CampaignState, 'region' | 'version'>): RegionContent {
  if (state.region === 'mines') return MINES;
  if (state.region === 'swamp') return SWAMP;
  if (state.region === 'ruins') return RUINS;
  return forestOf(state.version);
}
