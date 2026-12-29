import { campaignProgressOf } from '@src/adventure/rules/campaign-progress.util';
import type { CampaignProgressSource } from '@src/adventure/rules/campaign-progress.util';

const state = (patch: Partial<CampaignProgressSource> = {}): CampaignProgressSource => ({
  focusDone: 0,
  marks: [],
  endingId: null,
  pendingDecision: null,
  camp: null,
  ...patch,
});

describe('campaignProgressOf', () => {
  it('não mostra regiões nem marcos quando a campanha não existe ou não começou', () => {
    expect(campaignProgressOf(null)).toEqual({ regions: [], milestones: [] });
    expect(campaignProgressOf(state())).toEqual({ regions: [], milestones: [] });
  });

  it('mostra somente a região em andamento no primeiro foco', () => {
    expect(campaignProgressOf(state({ focusDone: 1 }))).toEqual({
      regions: [{ id: 'forest', status: 'active' }],
      milestones: [],
    });
  });

  it('preserva regiões concluídas e marcos conquistados sem listar regiões futuras', () => {
    expect(
      campaignProgressOf(
        state({
          region: 'mines',
          version: 2,
          marks: ['sino', 'grolm-livre', 'nara'],
        }),
      ),
    ).toEqual({
      regions: [
        { id: 'forest', status: 'completed' },
        { id: 'mines', status: 'active' },
      ],
      milestones: ['orvalho-salva', 'grolm-livre', 'nara-de-volta'],
    });
  });

  it('não antecipa o marco de Orvalho antes do final da Floresta', () => {
    expect(
      campaignProgressOf(
        state({
          focusDone: 9,
          version: 2,
          marks: ['nara', 'sino'],
        }),
      ).milestones,
    ).toEqual([]);
  });

  it('reconhece a versão antiga apenas com as condições do final de Nara', () => {
    expect(
      campaignProgressOf(
        state({
          region: 'mines',
          version: 1,
          marks: ['nara'],
        }),
      ).milestones,
    ).toEqual([]);
    expect(
      campaignProgressOf(
        state({
          region: 'mines',
          version: 1,
          marks: ['nara', 'atalho'],
        }),
      ).milestones,
    ).toEqual(['orvalho-salva', 'nara-de-volta']);
  });

  it('reconhece a recuperação do sino e o retorno de Nara apenas após alcançar suas regiões', () => {
    expect(
      campaignProgressOf(
        state({
          region: 'mines',
          marks: ['badalo-devolvido'],
        }),
      ).milestones,
    ).toEqual(['orvalho-salva']);
    expect(
      campaignProgressOf(
        state({
          region: 'swamp',
          marks: ['nara-resgatada'],
        }),
      ).milestones,
    ).toEqual(['nara-de-volta']);
  });
});
