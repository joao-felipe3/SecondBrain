import { MarketPrepService } from '../../../src/nutrition/market-prep.service';
import type { NutritionService } from '../../../src/nutrition/nutrition.service';
import type { CommitmentsService } from '../../../src/routine/commitments/commitments.service';

function makeQuery<T>(value: T) {
  return {
    sort: jest.fn().mockReturnThis(),
    lean: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue(value),
  };
}

describe('MarketPrepService (Fase 19 — Fatia 2)', () => {
  const pantryModel = {
    find: jest.fn(),
    findOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
    create: jest.fn(),
    deleteOne: jest.fn(),
  };

  const shoppingModel = {
    findOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
  };

  const prepModel = {
    findOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
  };

  const nutritionMock = {
    getWeekPlan: jest.fn(),
    listRecipes: jest.fn(),
  } as unknown as NutritionService;

  const commitmentsMock = {
    create: jest.fn(),
    update: jest.fn(),
  } as unknown as CommitmentsService;

  let service: MarketPrepService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new MarketPrepService(
      pantryModel as never,
      shoppingModel as never,
      prepModel as never,
      nutritionMock,
      { getState: jest.fn().mockResolvedValue({ tzOffsetMinutes: 180 }) } as never,
      commitmentsMock,
    );
  });

  it('envia item marcado como comprado para a despensa quando sendToPantry está ativo', async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    const listDoc = {
      _id: 'list-1',
      weekStart: '2026-12-28',
      generatedAt: new Date(),
      items: [
        {
          id: 'auto_arroz',
          name: 'Arroz integral',
          quantity: 1,
          unit: 'kg',
          aisle: 'pantry',
          neededQuantity: 1,
          pantryDeducted: 0,
          checked: false,
          manual: false,
          recipeTitles: ['Bowl'],
          addedToPantry: false,
        },
      ],
      save,
      toObject() {
        return {
          _id: this._id,
          weekStart: this.weekStart,
          generatedAt: this.generatedAt,
          items: this.items,
        };
      },
    };

    shoppingModel.findOne.mockReturnValue({ exec: jest.fn().mockResolvedValue(listDoc) });
    pantryModel.create.mockResolvedValue({
      toObject: () => ({
        _id: 'p1',
        name: 'Arroz integral',
        quantity: 1,
        unit: 'kg',
        aisle: 'pantry',
        status: 'in_stock',
        storageLocation: 'pantry',
        expiresOn: null,
        notes: '',
      }),
    });

    const updated = await service.updateShoppingItem('u1', 'auto_arroz', {
      weekStart: '2026-12-28',
      checked: true,
      sendToPantry: true,
    });

    expect(pantryModel.create).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(updated.items[0]).toMatchObject({ checked: true, addedToPantry: true });
  });

  it('reserva o bloco de Dia de Cozinhar na Rotina Invisível via CommitmentsService', async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    const prepDoc = {
      _id: 'prep-1',
      weekStart: '2026-12-28',
      prepDate: '2026-12-27',
      startMinute: 900,
      durationMinutes: 90,
      routineCommitmentId: null as string | null,
      steps: [],
      reminders: [],
      save,
      toObject() {
        return {
          _id: this._id,
          weekStart: this.weekStart,
          prepDate: this.prepDate,
          startMinute: this.startMinute,
          durationMinutes: this.durationMinutes,
          routineCommitmentId: this.routineCommitmentId,
          steps: this.steps,
          reminders: this.reminders,
        };
      },
    };

    prepModel.findOne
      .mockReturnValueOnce(makeQuery(prepDoc))
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(prepDoc) });

    (commitmentsMock.create as jest.Mock).mockResolvedValue({ id: 'comm-42' });

    const reserved = await service.reservePrepInRoutine('u1', {
      weekStart: '2026-12-28',
      prepDate: '2026-12-27',
      startMinute: 930,
      durationMinutes: 120,
    });

    expect(commitmentsMock.create).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({
        date: '2026-12-27',
        startMinute: 930,
        durationMinutes: 120,
      }),
    );
    expect(reserved.routineCommitmentId).toBe('comm-42');
  });
});
