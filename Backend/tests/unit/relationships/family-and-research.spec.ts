import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { buildRelationshipResearchPrompt } from '../../../src/ai/prompts/relationships/research-suggestions.prompts';
import {
  buildGroundedResearchOptions,
  buildMinimalResearchPreview,
  detectForbiddenAiIntent,
  normalizeResearchUrl,
  sanitizeResearchCriteriaText,
} from '../../../src/relationships/relationship-ai.rules';
import { RelationshipResearchController } from '../../../src/relationships/relationship-research.controller';
import { RelationshipResearchService } from '../../../src/relationships/relationship-research.service';
import { RelationshipsService } from '../../../src/relationships/relationships.service';
import { encryptPayload, generateDek } from '../../../src/relationships/vault-crypto.util';

describe('Fase 20 — Fatia 5: Família e Amigos + "Pensei em você" (Itens 34–35)', () => {
  it('sugere mandar um oi para família/amigos no intervalo escolhido sem contador de atraso e atualiza no touch', async () => {
    const dek = generateDek();
    const partnerId = new Types.ObjectId();
    const friendId = new Types.ObjectId();
    const recentFriendId = new Types.ObjectId();

    const store = [
      {
        _id: partnerId,
        userId: 'default-user',
        role: 'partner',
        isPrimaryPartner: true,
        encryptedPayload: encryptPayload(dek, {
          displayName: 'Marina',
          nickname: 'Mari',
          essentials: { sizes: [], allergies: [], favorites: [], supportStyle: '' },
          circle: [],
          goals: [],
          notesSummary: '',
          checkInIntervalDays: null,
          lastContactAt: null,
          lastTopic: '',
        }),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        _id: friendId,
        userId: 'default-user',
        role: 'friend',
        isPrimaryPartner: false,
        encryptedPayload: encryptPayload(dek, {
          displayName: 'Lucas',
          nickname: '',
          essentials: { sizes: [], allergies: [], favorites: [], supportStyle: '' },
          circle: [],
          goals: [],
          notesSummary: '',
          checkInIntervalDays: 14,
          lastContactAt: '2026-04-01',
          lastTopic: 'Viagem para o Chile',
        }),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        _id: recentFriendId,
        userId: 'default-user',
        role: 'family',
        isPrimaryPartner: false,
        encryptedPayload: encryptPayload(dek, {
          displayName: 'Mãe',
          nickname: '',
          essentials: { sizes: [], allergies: [], favorites: [], supportStyle: '' },
          circle: [],
          goals: [],
          notesSummary: '',
          checkInIntervalDays: 14,
          lastContactAt: '2026-05-10',
          lastTopic: 'Almoço de domingo',
        }),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    const personModel = {
      find: jest.fn().mockReturnValue({
        sort: () => ({ lean: () => ({ exec: jest.fn().mockResolvedValue(store) }) }),
      }),
      findOne: jest.fn().mockImplementation(({ _id }: { _id: { $eq: string } }) => ({
        exec: jest.fn().mockImplementation(async () => {
          const found = store.find((s) => String(s._id) === _id.$eq);
          if (!found) return null;
          return {
            ...found,
            save: jest.fn().mockImplementation(async function (this: (typeof store)[number]) {
              const idx = store.findIndex((s) => String(s._id) === String(this._id));
              if (idx >= 0) store[idx] = this;
            }),
            toObject() {
              return this;
            },
          };
        }),
      })),
    };
    const vault = {
      requireDek: jest.fn().mockReturnValue(dek),
      today: async () => new Date().toISOString().slice(0, 10),
      getStatus: jest.fn().mockResolvedValue({ researchAiEnabled: true }),
    };
    const service = new RelationshipsService(
      vault as never,
      personModel as never,
      {} as never,
      {} as never,
    );

    const suggestions = await service.listThoughtOfYouSuggestions('default-user', 'tok', '2026-05-11');
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0].displayName).toBe('Lucas');
    expect(suggestions[0].lastTopic).toBe('Viagem para o Chile');
    expect(suggestions[0].prompt).toContain('Viagem para o Chile');
    // Item 35: nunca expõe contador de atraso
    expect(JSON.stringify(suggestions[0])).not.toMatch(/atras|overdue|daysAgo|dias sem/i);

    const touched = await service.recordContactTouch('default-user', 'tok', friendId.toHexString(), {
      lastTopic: 'Fotos do Atacama',
    });
    expect(touched.lastTopic).toBe('Fotos do Atacama');

    await expect(
      service.recordContactTouch('default-user', 'tok', new Types.ObjectId().toHexString(), {}),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('Fase 20 — Fatia 6: Pesquisa sob pedido, prévia mínima e recusa determinística (Itens 36–39)', () => {
  it('bloqueia julgamento de brigas e redação de mensagens sem chamar IA (Item 39)', () => {
    const judge = detectForbiddenAiIntent('Quem tem razão nessa briga de ontem?');
    expect(judge?.blocked).toBe(true);
    expect(judge?.category).toBe('judge_or_evaluate');
    expect(judge?.reflectionQuestions.length).toBeGreaterThanOrEqual(3);

    const msg = detectForbiddenAiIntent('Escreva uma mensagem de desculpas para ela');
    expect(msg?.blocked).toBe(true);
    expect(msg?.category).toBe('write_personal_message');
    expect(msg?.reflectionQuestions.length).toBeGreaterThanOrEqual(3);

    expect(detectForbiddenAiIntent('gosta de peônias, até R$ 150, sábado à tarde')).toBeNull();
    expect(detectForbiddenAiIntent('')).toBeNull();
  });

  it('monta prévia mínima removendo nomes, contatos, saúde e brigas e valida URLs (Item 37)', () => {
    const { cleaned, removedItems } = sanitizeResearchCriteriaText(
      'Marina gosta de peônias, email marina@test.com, tel 11 99999-8888, terapia e briga',
      ['Marina', 'Mari'],
    );
    expect(cleaned).not.toContain('Marina');
    expect(cleaned).not.toContain('marina@test.com');
    expect(cleaned).not.toContain('terapia');
    expect(removedItems).toEqual(
      expect.arrayContaining([
        'nome/apelido',
        'e-mail',
        'telefone',
        'saúde/diagnóstico',
        'briga/conflito',
      ]),
    );

    const preview = buildMinimalResearchPreview({
      kind: 'gift',
      linkedNoteText: 'Marina ama café especial',
      queryText: 'sábado à tarde',
      maxBudgetBrl: 150,
      cityHint: 'Curitiba',
      forbiddenNames: ['Marina'],
    });
    expect(preview.previewText).toContain('até R$ 150');
    expect(preview.previewText).not.toContain('Marina');

    expect(normalizeResearchUrl('https://floricultura.exemplo.com/peonias')).toBe(
      'https://floricultura.exemplo.com/peonias',
    );
    expect(normalizeResearchUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeResearchUrl('nao-e-url')).toBeNull();

    const prompt = buildRelationshipResearchPrompt({
      kind: 'gift',
      approvedPreviewText: 'gosta de peônias, até R$ 150',
    });
    expect(prompt).toContain('gosta de peônias');

    const grounded = buildGroundedResearchOptions(
      'Buquê de peônias frescas',
      [{ title: 'Floricultura Jardim', url: 'https://jardim.exemplo.com' }],
      '2026-05-11',
      'Ligado à nota',
    );
    expect(grounded[0].isSuggestion).toBe(true);
    expect(grounded[0].url).toBe('https://jardim.exemplo.com/');

    const textOnly = buildGroundedResearchOptions('Ideia resumida', [], '2026-05-11', 'Nota');
    expect(textOnly).toHaveLength(1);
    expect(buildGroundedResearchOptions('', [], '2026-05-11', 'Nota')).toEqual([]);
  });

  it('executa prévia, recusa sem IA, pesquisa grounded com IA e fallback local quando IA está desligada ou falha', async () => {
    const dek = generateDek();
    const personId = new Types.ObjectId().toHexString();
    const noteId = new Types.ObjectId().toHexString();

    const personDoc = {
      _id: personId,
      userId: 'default-user',
      encryptedPayload: encryptPayload(dek, { displayName: 'Marina', nickname: 'Mari' }),
    };
    const noteDoc = {
      _id: noteId,
      userId: 'default-user',
      personId,
      encryptedPayload: encryptPayload(dek, { text: 'Marina ama peônias e café coado' }),
    };
    const ideaDoc = {
      _id: new Types.ObjectId(),
      userId: 'default-user',
      personId,
      encryptedPayload: encryptPayload(dek, { title: 'Cafeteria artesanal', notes: 'Sábado cedo' }),
    };

    const personModel = {
      find: jest.fn().mockReturnValue({
        select: () => ({ lean: () => ({ exec: jest.fn().mockResolvedValue([personDoc]) }) }),
      }),
      findOne: jest.fn().mockReturnValue({
        lean: () => ({ exec: jest.fn().mockResolvedValue(personDoc) }),
      }),
    };
    const noteModel = {
      findOne: jest.fn().mockReturnValue({
        lean: () => ({ exec: jest.fn().mockResolvedValue(noteDoc) }),
      }),
      find: jest.fn().mockReturnValue({
        sort: () => ({
          limit: () => ({ lean: () => ({ exec: jest.fn().mockResolvedValue([noteDoc]) }) }),
        }),
      }),
    };
    const dateIdeaModel = {
      find: jest.fn().mockReturnValue({
        sort: () => ({
          limit: () => ({ lean: () => ({ exec: jest.fn().mockResolvedValue([ideaDoc]) }) }),
        }),
      }),
    };
    const vault = {
      requireDek: jest.fn().mockReturnValue(dek),
      today: async () => new Date().toISOString().slice(0, 10),
      getStatus: jest.fn().mockResolvedValue({ researchAiEnabled: true }),
    };
    const executor = {
      searchGrounded: jest.fn().mockResolvedValue({
        text: 'Buquê de peônias na Floricultura Central (~R$ 130)',
        sources: [{ title: 'Floricultura Central', url: 'https://flor.exemplo.com/peonias' }],
        model: 'gemini-2.5-flash',
      }),
    };
    const settings = { getSettings: jest.fn().mockResolvedValue({ aiEnabled: true }) };

    const service = new RelationshipResearchService(
      personModel as never,
      noteModel as never,
      dateIdeaModel as never,
      vault as never,
      executor as never,
      settings as never,
    );
    const controller = new RelationshipResearchController(service);

    // 1. Prévia bloqueia intenção proibida (Item 39)
    const blockedPreview = await controller.preview('default-user', 'tok', {
      personId,
      kind: 'gift',
      queryText: 'Escreva uma carta de desculpas para Marina',
    });
    expect(blockedPreview.blocked).toBe(true);
    expect(executor.searchGrounded).not.toHaveBeenCalled();

    // 2. Prévia limpa remove nome da pessoa (Item 37)
    const okPreview = await controller.preview('default-user', 'tok', {
      personId,
      kind: 'gift',
      linkedNoteId: noteId,
      maxBudgetBrl: 150,
      whenHint: 'sábado à tarde',
    });
    expect(okPreview.blocked).toBe(false);
    expect(okPreview.previewText).not.toContain('Marina');
    expect(okPreview.previewText).toContain('até R$ 150');

    // 3. Execução sem confirmação é rejeitada
    await expect(
      controller.execute('default-user', 'tok', {
        personId,
        kind: 'gift',
        approvedPreviewText: okPreview.previewText,
        previewConfirmed: false,
      }),
    ).rejects.toThrow(BadRequestException);

    // 4. Execução com intenção proibida no texto editado também bloqueia sem chamar IA
    const blockedExec = await controller.execute('default-user', 'tok', {
      personId,
      kind: 'date',
      approvedPreviewText: 'Avalie a nossa relação e diga quem está errado',
      previewConfirmed: true,
    });
    expect(blockedExec.blocked).toBe(true);
    expect(executor.searchGrounded).not.toHaveBeenCalled();

    // 5. Execução grounded com IA ligada (Itens 36 e 38)
    const groundedExec = await controller.execute('default-user', 'tok', {
      personId,
      kind: 'gift',
      approvedPreviewText: okPreview.previewText,
      previewConfirmed: true,
      linkedNoteId: noteId,
    });
    expect(groundedExec.aiUsed).toBe(true);
    expect(groundedExec.options[0].isSuggestion).toBe(true);
    expect(groundedExec.options[0].url).toBe('https://flor.exemplo.com/peonias');

    // 6. Fallback local quando pesquisa com IA está desligada no cofre (Item 38)
    vault.getStatus.mockResolvedValueOnce({ researchAiEnabled: false });
    const offlineVaultExec = await controller.execute('default-user', 'tok', {
      personId,
      kind: 'date',
      approvedPreviewText: 'café especial',
      previewConfirmed: true,
    });
    expect(offlineVaultExec.aiUsed).toBe(false);
    expect(offlineVaultExec.options.length).toBeGreaterThan(0);

    // 6b. Fallback local quando settings.aiEnabled está falso (Item 38)
    settings.getSettings.mockResolvedValueOnce({ aiEnabled: false });
    const offlineExec = await controller.execute('default-user', 'tok', {
      personId,
      kind: 'date',
      approvedPreviewText: 'café especial',
      previewConfirmed: true,
    });
    expect(offlineExec.aiUsed).toBe(false);
    expect(offlineExec.options.length).toBeGreaterThan(0);

    // 7. Fallback local quando pesquisa web falha + validações de entrada vazia e pessoa ausente
    executor.searchGrounded.mockRejectedValueOnce(new Error('offline'));
    const errorFallback = await controller.execute('default-user', 'tok', {
      personId,
      kind: 'date',
      approvedPreviewText: 'café especial',
      previewConfirmed: true,
    });
    expect(errorFallback.aiUsed).toBe(false);
    expect(errorFallback.options.length).toBeGreaterThan(0);

    await expect(
      controller.execute('default-user', 'tok', {
        personId,
        kind: 'gift',
        approvedPreviewText: 'Marina',
        previewConfirmed: true,
      }),
    ).rejects.toThrow(BadRequestException);

    const noExecutorService = new RelationshipResearchService(
      {
        findOne: jest
          .fn()
          .mockReturnValue({ lean: () => ({ exec: jest.fn().mockResolvedValue(null) }) }),
      } as never,
      noteModel as never,
      dateIdeaModel as never,
      vault as never,
    );
    await expect(
      noExecutorService.previewResearch('default-user', 'tok', { personId, kind: 'gift' }),
    ).rejects.toThrow(NotFoundException);
  });
});
