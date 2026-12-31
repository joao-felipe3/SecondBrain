import { Types } from 'mongoose';
import {
  computeProtectedWindowBounds,
  evaluateNextWeekSpace,
  mapHeroEnergyToLevel,
  suggestDateIdeas,
  type DateIdeaView,
} from '../../../src/relationships/relationship-dates-time.rules';
import { RelationshipDatesTimeService } from '../../../src/relationships/relationship-dates-time.service';
import { generateDek } from '../../../src/relationships/vault-crypto.util';
import { PushService } from '../../../src/notifications-push/push.service';

function makeIdea(overrides: Partial<DateIdeaView> = {}): DateIdeaView {
  return {
    id: 'idea-1',
    personId: 'p1',
    title: 'Oficina de cerâmica',
    costLevel: 'medium',
    estimatedCostBrl: 140,
    durationMinutes: 120,
    travelMinutes: 20,
    weather: 'indoor',
    energyRequired: 'medium',
    needsReservation: true,
    reservationLeadDays: 3,
    reservationInfo: 'Reservar no site',
    tried: false,
    wantToRepeat: false,
    notes: '',
    createdAt: '2026-05-11T10:00:00Z',
    ...overrides,
  };
}

describe('Fase 20 — Fatia 3: regras de Encontros e Tempo Protegido', () => {
  it('mapeia Energia (Fase 14) e sugere encontros respeitando tempo+trajeto, orçamento, clima e "Algo novo juntos"', () => {
    expect(mapHeroEnergyToLevel(25)).toBe('low');
    expect(mapHeroEnergyToLevel(55)).toBe('medium');
    expect(mapHeroEnergyToLevel(85)).toBe('high');

    const ideas: DateIdeaView[] = [
      makeIdea({
        id: 'new-fit',
        title: 'Cafeteria nova',
        estimatedCostBrl: 70,
        durationMinutes: 90,
        travelMinutes: 15,
        energyRequired: 'low',
        tried: false,
        needsReservation: true,
        reservationLeadDays: 2,
      }),
      makeIdea({
        id: 'too-long',
        title: 'Trilha longa',
        durationMinutes: 180,
        travelMinutes: 45,
        energyRequired: 'high',
        weather: 'outdoor',
        tried: false,
      }),
      makeIdea({
        id: 'already-tried',
        title: 'Cinema do bairro',
        estimatedCostBrl: 80,
        durationMinutes: 110,
        travelMinutes: 10,
        energyRequired: 'low',
        tried: true,
        wantToRepeat: true,
      }),
    ];

    const res = suggestDateIdeas(ideas, {
      date: '2026-05-15',
      energyScore: 35,
      energyLevel: 'low',
      availableMinutes: 150,
      maxBudgetBrl: 100,
      weather: 'indoor',
      onlyNewTogether: true,
    });

    expect(res).toHaveLength(1);
    expect(res[0].idea.id).toBe('new-fit');
    expect(res[0].totalMinutesWithTravel).toBe(120);
    expect(res[0].reservationReminder).toContain('2 dia(s)');
    expect(res[0].travelReminder).toContain('30 min de deslocamento');
  });

  it('avisa antes de faltar tempo falando apenas da agenda (nunca da relação) e silencia se já há bloco reservado', () => {
    const packedDays = [
      { date: '2026-05-18', freeMinutes: 60, bestSlotStartMinute: 1200, bestSlotDurationMinutes: 60 },
      { date: '2026-05-19', freeMinutes: 45, bestSlotStartMinute: 1200, bestSlotDurationMinutes: 45 },
      { date: '2026-05-20', freeMinutes: 90, bestSlotStartMinute: 1170, bestSlotDurationMinutes: 90 },
      { date: '2026-05-21', freeMinutes: 30, bestSlotStartMinute: 1260, bestSlotDurationMinutes: 30 },
      { date: '2026-05-22', freeMinutes: 120, bestSlotStartMinute: 1140, bestSlotDurationMinutes: 120 },
      { date: '2026-05-23', freeMinutes: 180, bestSlotStartMinute: 960, bestSlotDurationMinutes: 180 },
      { date: '2026-05-24', freeMinutes: 90, bestSlotStartMinute: 1020, bestSlotDurationMinutes: 90 },
    ];

    const warning = evaluateNextWeekSpace(packedDays, 0);
    expect(warning.shouldWarn).toBe(true);
    expect(warning.message).toMatch(/agenda/i);
    expect(warning.message).not.toMatch(/relação|namoro|casal|parceir/i);
    expect(warning.suggestedSlots.length).toBeGreaterThan(0);

    const alreadyReserved = evaluateNextWeekSpace(packedDays, 1);
    expect(alreadyReserved.shouldWarn).toBe(false);
    expect(alreadyReserved.message).toBeNull();
  });

  it('calcula limites UTC da janela protegida corretamente', () => {
    const { startAt, endAt } = computeProtectedWindowBounds('2026-05-15', 1170, 90, 180);
    expect(endAt.getTime() - startAt.getTime()).toBe(90 * 60_000);
  });
});

describe('Fase 20 — Fatia 3: serviço de Tempo Protegido, Rotina "Reservado" e silêncio no Push', () => {
  it('cria bloco protegido como "Reservado" na rotina, registra ProtectedWindow opaca e limpa ao remover', async () => {
    const dek = generateDek();
    const personId = new Types.ObjectId().toHexString();
    const blockId = new Types.ObjectId();

    const personModel = {
      exists: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({ _id: personId }) }),
    };
    const ideaModel = { find: jest.fn(), create: jest.fn() };
    let storedBlock: Record<string, unknown> | null = null;
    const blockModel = {
      create: jest.fn().mockImplementation(async (doc: Record<string, unknown>) => {
        storedBlock = { _id: blockId, ...doc, createdAt: new Date() };
        return { _id: blockId, toObject: () => storedBlock };
      }),
      findOneAndDelete: jest.fn().mockImplementation(() => ({
        lean: () => ({ exec: jest.fn().mockResolvedValue(storedBlock) }),
      })),
    };
    const vault = { requireDek: jest.fn().mockReturnValue(dek) };
    const commitments = {
      create: jest.fn().mockResolvedValue({ id: 'comm-reserved-1', name: 'Reservado' }),
      remove: jest.fn().mockResolvedValue({ deleted: true }),
    };
    const protectedWindows = {
      upsertWindow: jest.fn().mockResolvedValue(undefined),
      removeBySource: jest.fn().mockResolvedValue(undefined),
    };

    const service = new RelationshipDatesTimeService(
      personModel as never,
      ideaModel as never,
      blockModel as never,
      vault as never,
      commitments as never,
      undefined,
      undefined,
      protectedWindows as never,
    );

    const { block } = await service.createProtectedBlock('default-user', 'tok', {
      personId,
      title: 'Jantar sem celular com Marina',
      date: '2026-05-15',
      startMinute: 1200,
      durationMinutes: 120,
      isRitual: true,
      silenceGuardian: true,
      muteWorkNotices: true,
      tzOffsetMinutes: 180,
    });

    expect(commitments.create).toHaveBeenCalledWith('default-user', {
      name: 'Reservado',
      date: '2026-05-15',
      startMinute: 1200,
      durationMinutes: 120,
    });
    expect(protectedWindows.upsertWindow).toHaveBeenCalledWith(
      'default-user',
      expect.objectContaining({
        sourceRefId: blockId.toHexString(),
        silenceGuardian: true,
        muteWorkNotices: true,
      }),
    );
    expect(block.title).toBe('Jantar sem celular com Marina');
    expect(JSON.stringify(storedBlock)).not.toContain('Marina');

    await service.deleteProtectedBlock('default-user', 'tok', block.id);
    expect(protectedWindows.removeBySource).toHaveBeenCalledWith('default-user', blockId.toHexString());
    expect(commitments.remove).toHaveBeenCalledWith('default-user', 'comm-reserved-1');
  });

  it('PushService segura avisos de trabalho durante uma janela protegida (Item 26)', async () => {
    const subModel = { find: jest.fn() };
    const settingsService = {
      getSettings: jest.fn().mockResolvedValue({
        pushNotificationsEnabled: true,
        silenceNotifications: false,
      }),
    };
    const routineService = { list: jest.fn().mockResolvedValue([]) };
    const absences = { away: jest.fn().mockResolvedValue({ spans: [], has: () => false }) };
    const protectedWindows = {
      isActiveAt: jest.fn().mockResolvedValue({
        active: true,
        until: '2026-05-15T23:00:00.000Z',
        silenceGuardian: true,
        muteWorkNotices: true,
      }),
    };

    const push = new PushService(
      subModel as never,
      settingsService as never,
      routineService as never,
      absences as never,
      undefined,
      protectedWindows as never,
    );

    const res = await push.sendPush(
      'default-user',
      { title: 'Aviso de tarefa', body: 'Hora do bloco' },
      new Date('2026-05-15T21:30:00.000Z'),
    );

    expect(res).toEqual({ sent: 0, deferred: true, reason: 'protected-window' });
  });
});
