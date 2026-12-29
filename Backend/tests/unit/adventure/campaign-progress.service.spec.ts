import { Test } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { CharacterService } from '@src/gamification/services/character.service';
import { SettingsService } from '@src/settings/settings.service';
import { DomainEventBus } from '@src/shared/events';
import { AdventureService } from '@src/adventure/services/adventure.service';
import { AdventureState } from '@src/adventure/schemas/adventure-state.schema';

describe('AdventureService.getCampaignProgress', () => {
  it('consulta o estado sem criar campanha para quem ainda não tem progresso', async () => {
    const exec = jest.fn().mockResolvedValue(null);
    const lean = jest.fn().mockReturnValue({ exec });
    const select = jest.fn().mockReturnValue({ lean });
    const findOne = jest.fn().mockReturnValue({ select });
    const create = jest.fn();
    const module = await Test.createTestingModule({
      providers: [
        AdventureService,
        { provide: getModelToken(AdventureState.name), useValue: { findOne, create } },
        { provide: CharacterService, useValue: {} },
        { provide: DomainEventBus, useValue: {} },
        { provide: SettingsService, useValue: {} },
      ],
    }).compile();

    try {
      const service = module.get(AdventureService);
      await expect(service.getCampaignProgress('default-user')).resolves.toEqual({
        regions: [],
        milestones: [],
      });
      expect(findOne).toHaveBeenCalledWith({ userId: 'default-user' });
      expect(select).toHaveBeenCalledWith(
        'region focusDone marks version endingId pendingDecision camp',
      );
      expect(create).not.toHaveBeenCalled();
    } finally {
      await module.close();
    }
  });
});
