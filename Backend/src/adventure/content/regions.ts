import type { CampaignState, RegionContent, RegionId } from '../adventure.types';
import { forestOf } from './forest';
import { MINES } from './mines.content';
import { RUINS } from './ruins.content';
import { SALAO } from './salao.content';
import { SWAMP } from './swamp.content';

/** as regiões na ordem da campanha; terminar uma abre a seguinte */
export const REGION_ORDER: RegionId[] = ['forest', 'mines', 'swamp', 'ruins', 'salao'];

export function contentOf(state: Pick<CampaignState, 'region' | 'version'>): RegionContent {
  if (state.region === 'mines') return MINES;
  if (state.region === 'swamp') return SWAMP;
  if (state.region === 'ruins') return RUINS;
  if (state.region === 'salao') return SALAO;
  return forestOf(state.version);
}
