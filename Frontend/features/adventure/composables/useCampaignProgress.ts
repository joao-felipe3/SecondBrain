import { ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { getUserId } from '~/composables/utils/userId';
import type { RegionId } from './useAdventure';

export type CampaignMilestoneId = 'orvalho-salva' | 'grolm-livre' | 'nara-de-volta';

export interface CampaignProgressView {
  regions: { id: RegionId; status: 'active' | 'completed' }[];
  milestones: CampaignMilestoneId[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isRegionId(value: unknown): value is RegionId {
  return (
    value === 'forest' ||
    value === 'mines' ||
    value === 'swamp' ||
    value === 'ruins' ||
    value === 'salao'
  );
}

function isMilestoneId(value: unknown): value is CampaignMilestoneId {
  return value === 'orvalho-salva' || value === 'grolm-livre' || value === 'nara-de-volta';
}

export function parseCampaignProgress(value: unknown): CampaignProgressView | null {
  if (!isRecord(value) || !Array.isArray(value.regions) || !Array.isArray(value.milestones)) return null;

  const regions: CampaignProgressView['regions'] = [];
  for (const marker of value.regions) {
    if (
      !isRecord(marker) ||
      !isRegionId(marker.id) ||
      (marker.status !== 'active' && marker.status !== 'completed')
    ) {
      return null;
    }
    regions.push({ id: marker.id, status: marker.status });
  }

  const milestones: CampaignMilestoneId[] = [];
  for (const milestone of value.milestones) {
    if (!isMilestoneId(milestone)) return null;
    milestones.push(milestone);
  }

  if (
    new Set(regions.map((region) => region.id)).size !== regions.length ||
    new Set(milestones).size !== milestones.length
  ) {
    return null;
  }

  return { regions, milestones };
}

export function useCampaignProgress() {
  const { get } = useApiFetch();
  const progress = ref<CampaignProgressView | null>(null);
  const isLoading = ref(true);
  const hasError = ref(false);
  let requestPending = false;

  async function load() {
    if (requestPending) return;
    requestPending = true;
    isLoading.value = true;
    hasError.value = false;

    try {
      const response = await get<unknown>(`/adventure/campaign-progress/${getUserId()}`);
      const parsed = parseCampaignProgress(response);
      if (!parsed) throw new Error('Resposta inválida para o progresso da campanha.');
      progress.value = parsed;
    } catch (error) {
      progress.value = null;
      hasError.value = true;
      console.warn('Não foi possível carregar as marcas da campanha.', error);
    } finally {
      isLoading.value = false;
      requestPending = false;
    }
  }

  return { progress, isLoading, hasError, load };
}
