import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { RelationshipDatesTimeController } from '../../../src/relationships/relationship-dates-time.controller';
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
import { ProtectedWindowService } from '../../../src/shared/protected-window/protected-window.service';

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
    const vault = {
      requireDek: jest.fn().mockReturnValue(dek),
      today: async () => new Date().toISOString().slice(0, 10),
    };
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

    // Item 25: ritual recorrente semanal cria N ocorrências "Reservado" + ProtectedWindow com tzOffset
    commitments.create.mockClear();
    protectedWindows.upsertWindow.mockClear();
    const ritualRes = await service.createProtectedBlock('default-user', 'tok', {
      personId,
      title: 'Jantar de sexta',
      date: '2026-05-15',
      startMinute: 1170,
      durationMinutes: 120,
      isRitual: true,
      recurrenceWeeklyDay: 5,
      repeatWeeks: 3,
      tzOffsetMinutes: 180,
    });
    expect(ritualRes.createdCount).toBe(3);
    expect(commitments.create).toHaveBeenCalledTimes(3);
    expect(commitments.create).toHaveBeenNthCalledWith(
      2,
      'default-user',
      expect.objectContaining({ name: 'Reservado', date: '2026-05-22' }),
    );
    expect(commitments.create).toHaveBeenNthCalledWith(
      3,
      'default-user',
      expect.objectContaining({ name: 'Reservado', date: '2026-05-29' }),
    );
    expect(protectedWindows.upsertWindow).toHaveBeenCalledTimes(3);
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

    expect(res).toMatchObject({ sent: 0, deferred: true, reason: 'protected-window' });
  });

  it('cobre ProtectedWindowService, regras auxiliares e todos os métodos de serviço/controller da Fatia 3', async () => {
    // 1. Regras auxiliares: faixas de custo sem valor explícito, lista vazia, wantToRepeat e leadDays = 0
    expect(evaluateNextWeekSpace([], 0).shouldWarn).toBe(false);
    const repeatRes = suggestDateIdeas(
      [
        makeIdea({
          id: 'free-repeat',
          costLevel: 'free',
          estimatedCostBrl: null,
          tried: true,
          wantToRepeat: true,
          needsReservation: true,
          reservationLeadDays: 0,
          reservationInfo: '',
          travelMinutes: 0,
          weather: 'any',
          energyRequired: 'low',
        }),
        makeIdea({ id: 'low-cost', costLevel: 'low', estimatedCostBrl: null, tried: false }),
        makeIdea({ id: 'med-cost', costLevel: 'medium', estimatedCostBrl: null, tried: false }),
        makeIdea({ id: 'high-cost', costLevel: 'high', estimatedCostBrl: null, tried: false }),
      ],
      {
        date: '2026-05-15',
        energyScore: 80,
        energyLevel: 'high',
        availableMinutes: null,
        maxBudgetBrl: 200,
        weather: 'outdoor',
        onlyNewTogether: false,
      },
    );
    expect(repeatRes.some((r) => r.idea.id === 'free-repeat')).toBe(true);
    expect(repeatRes.some((r) => r.idea.id === 'high-cost')).toBe(false);

    // 2. ProtectedWindowService (ativo, inativo, upsert, removeBySource, removeAllForUser)
    const now = new Date('2026-05-15T20:00:00.000Z');
    const pwModel = {
      find: jest
        .fn()
        .mockReturnValueOnce({
          sort: () => ({ lean: () => ({ exec: jest.fn().mockResolvedValue([]) }) }),
        })
        .mockReturnValueOnce({
          sort: () => ({
            lean: () => ({
              exec: jest.fn().mockResolvedValue([
                {
                  endAt: new Date('2026-05-15T22:00:00.000Z'),
                  silenceGuardian: true,
                  muteWorkNotices: false,
                },
              ]),
            }),
          }),
        }),
      updateOne: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({}) }),
      deleteOne: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({}) }),
      deleteMany: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({}) }),
    };
    const pwService = new ProtectedWindowService(pwModel as never);
    expect((await pwService.isActiveAt('u1', now)).active).toBe(false);
    const activePw = await pwService.isActiveAt('u1', now);
    expect(activePw.active).toBe(true);
    expect(activePw.silenceGuardian).toBe(true);
    expect(activePw.muteWorkNotices).toBe(false);
    await pwService.upsertWindow('u1', {
      sourceRefId: 'ref-1',
      startAt: now,
      endAt: new Date('2026-05-15T22:00:00.000Z'),
      silenceGuardian: false,
      muteWorkNotices: false,
    });
    await pwService.removeBySource('u1', 'ref-1');
    await pwService.removeAllForUser('u1');

    // 3. Service + Controller CRUD completo (date ideas, suggestions, protected blocks, week warning)
    const dek = generateDek();
    const personId = new Types.ObjectId().toHexString();
    const ideaId = new Types.ObjectId();
    const blockId = new Types.ObjectId();
    const missingId = new Types.ObjectId().toHexString();
    const ideasStore: Array<Record<string, unknown>> = [];
    const blocksStore: Array<Record<string, unknown>> = [];

    const personModel = {
      exists: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({ _id: personId }) }),
    };
    const ideaModel = {
      create: jest.fn().mockImplementation(async (doc: Record<string, unknown>) => {
        const saved = { _id: ideaId, ...doc, createdAt: new Date() };
        ideasStore.push(saved);
        return { toObject: () => saved };
      }),
      find: jest.fn().mockReturnValue({
        sort: () => ({ lean: () => ({ exec: jest.fn().mockImplementation(async () => ideasStore) }) }),
      }),
      findOne: jest.fn().mockImplementation(({ _id }: { _id: { $eq: string } }) => ({
        exec: jest.fn().mockImplementation(async () => {
          const doc = ideasStore.find((d) => String(d._id) === _id.$eq);
          if (!doc) return null;
          return {
            ...doc,
            save: jest.fn().mockResolvedValue(undefined),
            toObject() {
              return this;
            },
          };
        }),
      })),
      deleteOne: jest
        .fn()
        .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue({ deletedCount: 1 }) })
        .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue({ deletedCount: 0 }) }),
    };
    const blockModel = {
      create: jest.fn().mockImplementation(async (doc: Record<string, unknown>) => {
        const saved = { _id: blockId, ...doc, createdAt: new Date() };
        blocksStore.push(saved);
        return { _id: blockId, toObject: () => saved };
      }),
      find: jest.fn().mockReturnValue({
        sort: () => ({ lean: () => ({ exec: jest.fn().mockImplementation(async () => blocksStore) }) }),
      }),
      findOne: jest.fn().mockImplementation(({ _id }: { _id: { $eq: string } }) => ({
        exec: jest.fn().mockImplementation(async () => {
          const doc = blocksStore.find((d) => String(d._id) === _id.$eq);
          if (!doc) return null;
          return {
            ...doc,
            save: jest.fn().mockResolvedValue(undefined),
            toObject() {
              return this;
            },
          };
        }),
      })),
      findOneAndDelete: jest.fn().mockReturnValue({
        lean: () => ({ exec: jest.fn().mockResolvedValue(null) }),
      }),
      countDocuments: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(0) }),
    };
    const vault = {
      requireDek: jest.fn().mockReturnValue(dek),
      today: async () => new Date().toISOString().slice(0, 10),
    };
    const commitments = {
      create: jest.fn().mockResolvedValue({ id: 'comm-2', name: 'Reservado' }),
      remove: jest.fn().mockResolvedValue({ deleted: true }),
    };
    const routine = {
      budget: jest.fn().mockResolvedValue({
        freeMinutes: 90,
        windows: [{ start: 1140, end: 1230 }],
      }),
    };
    const energyReader = { read: jest.fn().mockResolvedValue({ level: 65 }) };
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
      routine as never,
      energyReader as never,
      protectedWindows as never,
    );
    const controller = new RelationshipDatesTimeController(service);

    const createdIdea = await controller.createDateIdea('default-user', 'tok', {
      personId,
      title: 'Café da tarde',
      durationMinutes: 60,
      travelMinutes: 10,
      energyRequired: 'low',
    });
    expect(createdIdea.idea.title).toBe('Café da tarde');
    expect(await controller.listDateIdeas('default-user', 'tok', personId, 'true')).toHaveLength(1);

    const updatedIdea = await controller.updateDateIdea('default-user', 'tok', createdIdea.idea.id, {
      title: 'Café da tarde especial',
      estimatedCostBrl: 90,
      travelMinutes: 15,
      needsReservation: true,
      reservationLeadDays: 1,
      reservationInfo: 'Mesa perto da janela',
      tried: true,
      wantToRepeat: true,
      costLevel: 'low',
      weather: 'indoor',
      energyRequired: 'low',
      durationMinutes: 75,
      notes: 'Muito bom',
    });
    expect(updatedIdea.tried).toBe(true);
    await expect(
      controller.updateDateIdea('default-user', 'tok', missingId, { tried: true }),
    ).rejects.toThrow(NotFoundException);

    const suggestions = await controller.suggestDates(
      'default-user',
      'tok',
      personId,
      '2026-05-15',
      '150',
      'indoor',
      'false',
    );
    expect(suggestions.context.energyScore).toBe(65);
    expect(suggestions.suggestions).toHaveLength(1);

    const fallbackService = new RelationshipDatesTimeService(
      personModel as never,
      ideaModel as never,
      blockModel as never,
      vault as never,
    );
    const fallbackSuggestions = await fallbackService.suggestDates('default-user', 'tok', {
      personId,
      availableMinutesOverride: 300,
    });
    expect(fallbackSuggestions.context.energyScore).toBe(60);
    const fallbackWarning = await fallbackService.getNextWeekSpaceWarning(
      'default-user',
      'tok',
      personId,
    );
    expect(fallbackWarning.shouldWarn).toBe(false);

    const createdBlock = await controller.createProtectedBlock('default-user', 'tok', {
      personId,
      title: 'Passeio de domingo',
      date: '2026-05-17',
      startMinute: 960,
      durationMinutes: 90,
    });
    expect(await controller.listProtectedBlocks('default-user', 'tok', personId)).toHaveLength(1);

    const cancelled = await controller.updateProtectedBlock(
      'default-user',
      'tok',
      createdBlock.block.id,
      {
        status: 'cancelled',
        reservationDone: true,
        silenceGuardian: false,
        muteWorkNotices: false,
        notes: 'Remarcado',
      },
    );
    expect(cancelled.status).toBe('cancelled');
    expect(commitments.remove).toHaveBeenCalledWith('default-user', 'comm-2');
    await expect(
      controller.updateProtectedBlock('default-user', 'tok', missingId, { status: 'completed' }),
    ).rejects.toThrow(NotFoundException);
    await expect(controller.deleteProtectedBlock('default-user', 'tok', missingId)).rejects.toThrow(
      NotFoundException,
    );

    const warning = await controller.getNextWeekSpaceWarning(
      'default-user',
      'tok',
      personId,
      '2026-05-15',
    );
    expect(warning.shouldWarn).toBe(true);

    expect(await controller.deleteDateIdea('default-user', 'tok', createdIdea.idea.id)).toEqual({
      deleted: true,
      id: createdIdea.idea.id,
    });
    await expect(controller.deleteDateIdea('default-user', 'tok', missingId)).rejects.toThrow(
      NotFoundException,
    );
  });
});
