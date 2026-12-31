import { RelationshipVaultService } from '@src/relationships/relationship-vault.service';
import { RelationshipsService } from '@src/relationships/relationships.service';

describe('RelationshipVaultService & RelationshipsService (Fase 20 — Fatia 1)', () => {
  const validPersonId = '507f1f77bcf86cd799439011';
  const validNoteId = '507f1f77bcf86cd799439012';
  const validThreadId = '507f1f77bcf86cd799439013';

  function createHarness() {
    let storedVault: Record<string, unknown> | null = null;
    const vaultModel = {
      findOne: jest.fn().mockImplementation(() => ({
        lean: () => ({ exec: jest.fn().mockResolvedValue(storedVault) }),
        exec: jest.fn().mockResolvedValue(
          storedVault
            ? {
                ...storedVault,
                save: jest.fn().mockImplementation(function (this: Record<string, unknown>) {
                  storedVault = { ...this };
                  return Promise.resolve(this);
                }),
              }
            : null,
        ),
      })),
      create: jest.fn().mockImplementation((doc: Record<string, unknown>) => {
        storedVault = { ...doc };
        return Promise.resolve(storedVault);
      }),
      updateOne: jest.fn().mockImplementation((_q: unknown, upd: { $set: Record<string, unknown> }) => {
        storedVault = { ...(storedVault ?? {}), ...upd.$set };
        return { exec: jest.fn().mockResolvedValue({ modifiedCount: 1 }) };
      }),
    };

    const threadStore: Array<Record<string, unknown>> = [];
    const threadModel = {
      countDocuments: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(1) }),
      find: jest.fn().mockReturnValue({
        sort: () => ({
          lean: () => ({ exec: jest.fn().mockImplementation(() => Promise.resolve(threadStore)) }),
        }),
      }),
      create: jest.fn().mockImplementation((doc: Record<string, unknown>) => {
        const created = { _id: validThreadId, ...doc, toObject: () => ({ _id: validThreadId, ...doc }) };
        threadStore.push({ _id: validThreadId, ...doc });
        return Promise.resolve(created);
      }),
      deleteMany: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({ deletedCount: 1 }) }),
    };

    let storedPerson: Record<string, unknown> | null = null;
    const personModel = {
      find: jest.fn().mockReturnValue({
        sort: () => ({
          lean: () => ({
            exec: jest
              .fn()
              .mockImplementation(() => Promise.resolve(storedPerson ? [storedPerson] : [])),
          }),
        }),
      }),
      findOne: jest.fn().mockImplementation(() => ({
        lean: () => ({ exec: jest.fn().mockResolvedValue(storedPerson) }),
        exec: jest.fn().mockResolvedValue(
          storedPerson
            ? {
                ...storedPerson,
                save: jest.fn().mockImplementation(function (this: Record<string, unknown>) {
                  storedPerson = { ...this };
                  return Promise.resolve(this);
                }),
                toObject() {
                  return storedPerson;
                },
              }
            : null,
        ),
      })),
      create: jest.fn().mockImplementation((doc: Record<string, unknown>) => {
        storedPerson = { _id: validPersonId, ...doc, createdAt: new Date(), updatedAt: new Date() };
        return Promise.resolve({ ...storedPerson, toObject: () => storedPerson });
      }),
      deleteOne: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({ deletedCount: 1 }) }),
    };

    let storedNote: Record<string, unknown> | null = null;
    const noteModel = {
      find: jest.fn().mockReturnValue({
        sort: () => ({
          lean: () => ({
            exec: jest.fn().mockImplementation(() => Promise.resolve(storedNote ? [storedNote] : [])),
          }),
        }),
      }),
      findOne: jest.fn().mockImplementation(() => ({
        exec: jest.fn().mockResolvedValue(
          storedNote
            ? {
                ...storedNote,
                save: jest.fn().mockImplementation(function (this: Record<string, unknown>) {
                  storedNote = { ...this };
                  return Promise.resolve(this);
                }),
                toObject() {
                  return storedNote;
                },
              }
            : null,
        ),
      })),
      create: jest.fn().mockImplementation((doc: Record<string, unknown>) => {
        storedNote = { _id: validNoteId, ...doc, createdAt: new Date(), updatedAt: new Date() };
        return Promise.resolve({ ...storedNote, toObject: () => storedNote });
      }),
      deleteMany: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({ deletedCount: 1 }) }),
    };

    const vault = new RelationshipVaultService(vaultModel as never, threadModel as never);
    const service = new RelationshipsService(
      vault,
      personModel as never,
      noteModel as never,
      threadModel as never,
    );

    return {
      vault,
      service,
      getStoredPerson: () => storedPerson,
      getStoredNote: () => storedNote,
      threadStore,
    };
  }

  it('cria cofre, cifra dados no banco, cria objetivo com fio aberto, confirma palpite e apaga pessoa por completo', async () => {
    const { vault, service, getStoredPerson, getStoredNote } = createHarness();

    // Acesso sem destrancar falha
    await expect(service.listPeople('user-1')).rejects.toThrow('Diário trancado');

    // Setup com senha gera código de recuperação único
    const setup = await vault.setupVault('user-1', {
      passphrase: 'pin-seguro-2026',
      autoLockMinutes: 10,
    });
    expect(setup.vaultToken).toBeTruthy();
    expect(setup.recoveryCode).toMatch(/^[A-Z2-9]{4}-/);
    expect(setup.status.discreteReminderText).toBe('Você tem um lembrete');

    // Cria página do par: conteúdo no banco fica cifrado
    const partner = await service.createPerson('user-1', setup.vaultToken, {
      displayName: 'Marina',
      essentials: { sizes: ['sapato 37'], allergies: ['amendoim'], favorites: ['peônias'] },
    });
    expect(partner.displayName).toBe('Marina');
    expect(JSON.stringify(getStoredPerson())).not.toContain('Marina');
    expect(JSON.stringify(getStoredPerson())).not.toContain('amendoim');

    // Objetivo dela cria fio aberto sem barra de progresso (Item 6)
    const goalRes = await service.upsertGoal('user-1', setup.vaultToken, partner.id, {
      title: 'Passar no mestrado',
      whyItMatters: 'Sonho antigo dela',
      nextMilestone: 'Prova de seleção',
      milestoneDate: '2026-06-15',
      howToSupport: 'Cuidar do jantar na semana da prova',
    });
    expect(goalRes.person.goals).toHaveLength(1);
    expect(goalRes.createdThread?.kind).toBe('goal_milestone');
    expect(goalRes.createdThread?.remindAt).toBe('2026-06-15');

    // Captura 5s como palpite + confirmação mantendo histórico (Itens 2, 3, 7 e 8)
    const createdNote = await service.createNote('user-1', setup.vaultToken, {
      personId: partner.id,
      text: 'Acho que ela veste sapato tamanho 37',
      origin: 'guess',
      inInbox: true,
    });
    expect(createdNote.note.confirmed).toBe(false);
    expect(createdNote.note.suggestedCategory).toBe('sizes');
    expect(JSON.stringify(getStoredNote())).not.toContain('sapato');

    const updatedNote = await service.updateNote('user-1', setup.vaultToken, createdNote.note.id, {
      text: 'Confirmado: sapato tamanho 38',
      category: 'sizes',
      confirmed: true,
      markReviewed: true,
    });
    expect(updatedNote.note.confirmed).toBe(true);
    expect(updatedNote.note.inInbox).toBe(false);
    expect(updatedNote.note.previousVersions).toHaveLength(1);
    expect(updatedNote.note.previousVersions[0].text).toContain('tamanho 37');

    // Exportação e exclusão completa por pessoa (Item 45)
    const exported = await service.exportPersonData('user-1', setup.vaultToken, partner.id);
    expect(exported.person.displayName).toBe('Marina');
    expect(exported.notes).toHaveLength(1);

    const deleted = await service.deletePersonCompletely('user-1', setup.vaultToken, partner.id);
    expect(deleted.deleted).toBe(true);
    expect(deleted.counts.notes).toBe(1);
    expect(deleted.counts.threads).toBe(1);

    // Pausar tranca e silencia lembretes sem apagar o cofre (Item 45)
    const pausedStatus = await vault.updateSettings('user-1', setup.vaultToken, { paused: true });
    expect(pausedStatus.paused).toBe(true);
    expect(pausedStatus.dueDiscreteReminderCount).toBe(0);
    expect(pausedStatus.discreteReminderText).toBeNull();
  });
});
