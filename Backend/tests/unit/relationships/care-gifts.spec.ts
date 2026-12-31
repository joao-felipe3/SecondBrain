import {
  computeGiftTimeline,
  computeStaggeredDateSchedule,
  pickOffDateTreatSuggestion,
  sortGiftIdeas,
} from '@src/relationships/relationship-care-gifts.rules';
import { RelationshipCareGiftsService } from '@src/relationships/relationship-care-gifts.service';
import { RelationshipVaultService } from '@src/relationships/relationship-vault.service';

describe('relationship-care-gifts.rules (Fase 20 — Itens 15, 17, 19 e 21)', () => {
  it('Item 15: calcula próxima ocorrência anual e avisos escalonados padrão (21, 7, 1 dias)', () => {
    const schedule = computeStaggeredDateSchedule(
      { monthDay: '06-20', exactDate: '2026-06-20', recurringYearly: true },
      '2026-05-11',
    );
    expect(schedule.nextOccurrence).toBe('2026-06-20');
    expect(schedule.daysUntil).toBe(40);
    expect(schedule.alertDates.map((a) => a.date)).toEqual(['2026-05-30', '2026-06-13', '2026-06-19']);
    expect(schedule.nextRemindAt).toBe('2026-05-30');
  });

  it('Item 17: ordena "Ela pediu" sempre no topo, à frente de ideias próprias e da IA', () => {
    const sorted = sortGiftIdeas([
      { id: '1', origin: 'ai_suggestion', status: 'idea', createdAt: '2026-05-11T12:00:00Z' },
      { id: '2', origin: 'my_idea', status: 'idea', createdAt: '2026-05-11T13:00:00Z' },
      { id: '3', origin: 'she_asked', status: 'idea', createdAt: '2026-05-10T09:00:00Z' },
      { id: '4', origin: 'she_asked', status: 'given', createdAt: '2026-05-11T14:00:00Z' },
    ]);
    expect(sorted.map((s) => s.id)).toEqual(['3', '2', '1', '4']);
  });

  it('Item 19: calcula datas de compra/embrulho/entrega e alerta antes de o prazo estourar', () => {
    const timeline = computeGiftTimeline(
      { targetDate: '2026-05-20', deliveryLeadDays: 7, status: 'planned' },
      '2026-05-10',
    );
    expect(timeline.buyByDate).toBe('2026-05-11');
    expect(timeline.wrapByDate).toBe('2026-05-19');
    expect(timeline.deliverByDate).toBe('2026-05-20');
    expect(timeline.deliveryRiskWarning).toContain('11/05');
  });

  it('Item 21: respeita desligamento do mimo fora de data e devolve sugestão em preview sem contador', () => {
    const disabled = pickOffDateTreatSuggestion({
      enabled: false,
      seedKey: 'u:p',
      todayKey: '2026-05-11',
      candidates: [{ sourceKind: 'note', sourceId: 'n1', title: 'Peônias', hint: 'Nota' }],
      forcePreview: true,
    });
    expect(disabled.enabled).toBe(false);
    expect(disabled.suggestion).toBeNull();

    const enabled = pickOffDateTreatSuggestion({
      enabled: true,
      seedKey: 'u:p',
      todayKey: '2026-05-11',
      candidates: [{ sourceKind: 'note', sourceId: 'n1', title: 'Peônias', hint: 'Nota' }],
      forcePreview: true,
    });
    expect(enabled.enabled).toBe(true);
    expect(enabled.suggestion?.title).toBe('Peônias');
  });
});

describe('RelationshipCareGiftsService (Itens 13, 14, 15, 16–20 e 46)', () => {
  const personId = '507f1f77bcf86cd799439011';
  const careId = '507f1f77bcf86cd799439021';
  const dateId = '507f1f77bcf86cd799439022';
  const giftId = '507f1f77bcf86cd799439023';

  it('reserva ajuda discreta apenas como "Reservado", cifra presentes e mantém histórico', async () => {
    let storedVault: Record<string, unknown> | null = null;
    const vaultModel = {
      findOne: jest.fn().mockImplementation(() => ({
        lean: () => ({ exec: jest.fn().mockResolvedValue(storedVault) }),
        exec: jest.fn().mockResolvedValue(storedVault),
      })),
      create: jest.fn().mockImplementation((doc: Record<string, unknown>) => {
        storedVault = { ...doc };
        return Promise.resolve(storedVault);
      }),
    };
    const threadModel = {
      countDocuments: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(0) }),
    };

    const careDocs: Array<Record<string, unknown>> = [];
    const careModel = {
      find: jest.fn().mockReturnValue({
        sort: () => ({ lean: () => ({ exec: jest.fn().mockResolvedValue(careDocs) }) }),
      }),
      create: jest.fn().mockImplementation((doc: Record<string, unknown>) => {
        const saved = { _id: careId, ...doc };
        careDocs.push(saved);
        return Promise.resolve({ ...saved, toObject: () => saved });
      }),
      findOneAndDelete: jest.fn().mockImplementation(() => ({
        lean: () => ({ exec: jest.fn().mockResolvedValue(careDocs[0] ?? null) }),
      })),
    };

    const dateDocs: Array<Record<string, unknown>> = [];
    const dateModel = {
      find: jest.fn().mockReturnValue({ lean: () => ({ exec: jest.fn().mockResolvedValue(dateDocs) }) }),
      create: jest.fn().mockImplementation((doc: Record<string, unknown>) => {
        const saved = { _id: dateId, ...doc };
        dateDocs.push(saved);
        return Promise.resolve({ ...saved, toObject: () => saved });
      }),
    };

    const giftDocs: Array<Record<string, unknown>> = [];
    const giftModel = {
      find: jest.fn().mockReturnValue({ lean: () => ({ exec: jest.fn().mockResolvedValue(giftDocs) }) }),
      create: jest.fn().mockImplementation((doc: Record<string, unknown>) => {
        const saved = { _id: giftId, ...doc };
        giftDocs.push(saved);
        return Promise.resolve({ ...saved, toObject: () => saved });
      }),
    };

    const noteModel = {
      find: jest.fn().mockReturnValue({ lean: () => ({ exec: jest.fn().mockResolvedValue([]) }) }),
    };

    const commitments = {
      create: jest.fn().mockResolvedValue({ id: 'comm-99' }),
      remove: jest.fn().mockResolvedValue({ deleted: true }),
    };

    const vault = new RelationshipVaultService(vaultModel as never, threadModel as never);
    const setup = await vault.setupVault('user-1', { passphrase: 'pin-super-seguro' });

    const service = new RelationshipCareGiftsService(
      vault,
      careModel as never,
      dateModel as never,
      giftModel as never,
      noteModel as never,
      commitments as never,
    );

    // Item 13 + Item 46: ajuda discreta reserva apenas "Reservado" na agenda!
    const helpRes = await service.createCareItem('user-1', setup.vaultToken, {
      personId,
      kind: 'discreet_help',
      title: 'Fazer mercado e deixar jantar pronto',
      heavyPeriodLabel: 'Semana de plantões',
      scheduledDate: '2026-05-14',
      startMinute: 18 * 60,
      durationMinutes: 60,
      reserveInRoutine: true,
    });
    expect(helpRes.item.routineCommitmentId).toBe('comm-99');
    expect(commitments.create).toHaveBeenCalledWith('user-1', {
      name: 'Reservado',
      date: '2026-05-14',
      startMinute: 18 * 60,
      durationMinutes: 60,
    });
    expect(JSON.stringify(careDocs[0])).not.toContain('plantões');

    // Item 15: data importante cifrada com avisos escalonados
    const dateView = await service.createDate('user-1', setup.vaultToken, {
      personId,
      title: 'Aniversário dela',
      exactDate: '2026-08-20',
      recurringYearly: true,
    });
    expect(dateView.leadDays).toEqual([21, 7, 1]);
    expect(JSON.stringify(dateDocs[0])).not.toContain('Aniversário');

    // Item 17 + 18: presente-experiência pedido por ela
    const giftView = await service.createGift('user-1', setup.vaultToken, {
      personId,
      title: 'Oficina de cerâmica juntos',
      kind: 'experience',
      origin: 'she_asked',
      reservationInfo: 'Sábado à tarde',
      validUntil: '2026-12-31',
    });
    expect(giftView.origin).toBe('she_asked');
    expect(giftView.kind).toBe('experience');
    expect(JSON.stringify(giftDocs[0])).not.toContain('cerâmica');

    // Remover ajuda discreta limpa também o bloco "Reservado" da rotina (Item 13)
    const removedCare = await service.removeCareItem('user-1', setup.vaultToken, careId);
    expect(removedCare.deleted).toBe(true);
    expect(commitments.remove).toHaveBeenCalledWith('user-1', 'comm-99');
  });
});
