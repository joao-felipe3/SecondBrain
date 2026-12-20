import type { CampaignState, Place, RegionId } from '../adventure.types';
import { PLACES } from '../content/places.content';
import { REGION_ORDER } from '../content/regions';

export type PlaceStatus = 'locked' | 'open' | 'here' | 'done';

export interface PlaceView {
  id: string;
  region: RegionId;
  title: string;
  status: PlaceStatus;
  /** por que está fechado */
  hint: string | null;
}

export const placeOf = (id: string): Place | undefined => PLACES.find((p) => p.id === id);

/** `ended`: a região atual já teve o seu final */
function statusOf(state: CampaignState, place: Place, ended: boolean): PlaceStatus {
  if (state.outing === place.id) return 'here';
  if ((state.places?.[place.id] ?? 0) >= place.steps.length) return 'done';
  const at = REGION_ORDER.indexOf(state.region ?? 'forest') + (ended ? 1 : 0);
  return REGION_ORDER.indexOf(place.key) < at ? 'open' : 'locked';
}

/** Os lugares das regiões por onde o herói já passou. */
export function placesOf(state: CampaignState, ended: boolean): PlaceView[] {
  const at = REGION_ORDER.indexOf(state.region ?? 'forest');
  return PLACES.filter((p) => REGION_ORDER.indexOf(p.region) <= at).map((place) => {
    const status = statusOf(state, place, ended);
    const { id, region, title, locked } = place;
    return { id, region, title, status, hint: status === 'locked' ? locked : null };
  });
}

export function visitPlace(state: CampaignState, id: string, ended: boolean): CampaignState {
  const place = placeOf(id);
  if (!place || statusOf(state, place, ended) !== 'open')
    throw new Error('Esse lugar ainda está fechado.');
  return { ...state, outing: id };
}

export const leavePlace = (state: CampaignState): CampaignState => ({ ...state, outing: null });
