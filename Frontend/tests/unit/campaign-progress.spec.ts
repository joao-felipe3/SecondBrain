import { describe, expect, it } from 'vitest';
import { parseCampaignProgress } from '~/features/adventure/composables/useCampaignProgress';

describe('parseCampaignProgress', () => {
  it('aceita o progresso estruturado pelo backend', () => {
    expect(
      parseCampaignProgress({
        regions: [
          { id: 'forest', status: 'completed' },
          { id: 'mines', status: 'active' },
        ],
        milestones: ['orvalho-salva'],
      }),
    ).toEqual({
      regions: [
        { id: 'forest', status: 'completed' },
        { id: 'mines', status: 'active' },
      ],
      milestones: ['orvalho-salva'],
    });
  });

  it('recusa regiões futuras desconhecidas e marcos fora do contrato', () => {
    expect(
      parseCampaignProgress({
        regions: [{ id: 'future-region', status: 'locked' }],
        milestones: ['orvalho-salva'],
      }),
    ).toBeNull();
    expect(
      parseCampaignProgress({
        regions: [{ id: 'forest', status: 'active' }],
        milestones: ['future-milestone'],
      }),
    ).toBeNull();
  });
});
