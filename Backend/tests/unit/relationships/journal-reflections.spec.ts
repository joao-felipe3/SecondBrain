import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { RelationshipJournalController } from '../../../src/relationships/relationship-journal.controller';
import {
  buildMomentsAlbumHtml,
  isAgreementDueForReview,
  mapOutcomeToAgreementStatus,
  sanitizePhotoDataUrl,
} from '../../../src/relationships/relationship-journal.rules';
import { RelationshipJournalService } from '../../../src/relationships/relationship-journal.service';
import { encryptPayload, generateDek } from '../../../src/relationships/vault-crypto.util';

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('Fase 20 — Fatia 4: regras do Diário de Momentos, Reflexões e Combinados', () => {
  it('valida foto data URL segura (rejeita SVG/HTML) e gera álbum HTML escapando texto (Item 28)', () => {
    expect(sanitizePhotoDataUrl(null)).toBeNull();
    expect(sanitizePhotoDataUrl('   ')).toBeNull();
    expect(sanitizePhotoDataUrl('data:image/png;base64,' + 'A'.repeat(1_000_000))).toBeNull();
    expect(sanitizePhotoDataUrl(TINY_PNG)).toBe(TINY_PNG);
    expect(sanitizePhotoDataUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBeNull();
    expect(sanitizePhotoDataUrl('javascript:alert(1)')).toBeNull();

    expect(buildMomentsAlbumHtml('Marina', [])).toContain('Nenhum momento registrado ainda');

    const html = buildMomentsAlbumHtml('Marina <script>', [
      {
        id: 'm1',
        personId: 'p1',
        date: '2026-05-11',
        hasPhoto: true,
        title: 'Viagem <img src=x>',
        text: 'Rimos muito!',
        photoDataUrl: TINY_PNG,
        photoCaption: 'Pôr do sol',
        createdAt: '2026-05-11T10:00:00Z',
      },
      {
        id: 'm2',
        personId: 'p1',
        date: '2026-05-12',
        hasPhoto: false,
        title: '',
        text: 'Sem foto',
        photoDataUrl: null,
        photoCaption: '',
        createdAt: '2026-05-12T10:00:00Z',
      },
    ]);
    expect(html).toContain('Marina &lt;script&gt;');
    expect(html).toContain('Viagem &lt;img src=x&gt;');
    expect(html).toContain(TINY_PNG);
    expect(html).not.toContain('<script>');
  });

  it('calcula revisão pendente de combinados e mapeia desfechos sem contar falhas (Item 32)', () => {
    expect(isAgreementDueForReview('active', '2026-05-10', '2026-05-11')).toBe(true);
    expect(isAgreementDueForReview('active', '2026-05-20', '2026-05-11')).toBe(false);
    expect(isAgreementDueForReview('retired', '2026-05-10', '2026-05-11')).toBe(false);
    expect(mapOutcomeToAgreementStatus('works')).toBe('active');
    expect(mapOutcomeToAgreementStatus('needs_change')).toBe('needs_change');
    expect(mapOutcomeToAgreementStatus('retired')).toBe('retired');
  });
});

describe('Fase 20 — Fatia 4: serviço de Momentos, Visão de Fora (Item 31), Segurança (Item 33) e Combinados', () => {
  it('cifra momento com foto, exporta álbum, bloqueia Visão de Fora antes de esfriar, dispara segurança e revisa combinado', async () => {
    const dek = generateDek();
    const personId = new Types.ObjectId().toHexString();
    const personDoc = {
      _id: personId,
      userId: 'default-user',
      encryptedPayload: encryptPayload(dek, { displayName: 'Marina' }),
    };

    const momentsStore: Array<Record<string, unknown>> = [];
    const reflectionsStore: Array<Record<string, unknown>> = [];
    const agreementsStore: Array<Record<string, unknown>> = [];

    const personModel = {
      findOne: jest.fn().mockReturnValue({
        lean: () => ({ exec: jest.fn().mockResolvedValue(personDoc) }),
      }),
    };
    const momentModel = {
      create: jest.fn().mockImplementation(async (doc: Record<string, unknown>) => {
        const saved = { _id: new Types.ObjectId(), ...doc, createdAt: new Date() };
        momentsStore.push(saved);
        return { toObject: () => saved };
      }),
      find: jest.fn().mockReturnValue({
        sort: () => ({ lean: () => ({ exec: jest.fn().mockImplementation(async () => momentsStore) }) }),
      }),
    };
    const reflectionModel = {
      create: jest.fn().mockImplementation(async (doc: Record<string, unknown>) => {
        const saved = { _id: new Types.ObjectId(), ...doc, createdAt: new Date() };
        reflectionsStore.push(saved);
        return { toObject: () => saved };
      }),
    };
    const agreementId = new Types.ObjectId();
    const agreementModel = {
      create: jest.fn().mockImplementation(async (doc: Record<string, unknown>) => {
        const saved = { _id: agreementId, ...doc, createdAt: new Date() };
        agreementsStore.push(saved);
        return { toObject: () => saved };
      }),
      findOne: jest.fn().mockImplementation(() => ({
        exec: jest.fn().mockImplementation(async () => {
          const doc = agreementsStore[0];
          if (!doc) return null;
          return {
            ...doc,
            save: jest.fn().mockImplementation(async function (this: Record<string, unknown>) {
              agreementsStore[0] = this;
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
    };

    const service = new RelationshipJournalService(
      personModel as never,
      momentModel as never,
      reflectionModel as never,
      agreementModel as never,
      vault as never,
    );
    const controller = new RelationshipJournalController(service);

    // 1. Momento cifrado com foto + álbum HTML (Item 28) via controller
    const { moment } = await controller.createMoment('default-user', 'tok', {
      personId,
      date: '2026-05-11',
      title: 'Café da manhã na varanda',
      text: 'Conversa leve de domingo',
      photoDataUrl: TINY_PNG,
    });
    expect(moment.hasPhoto).toBe(true);
    expect(JSON.stringify(momentsStore[0])).not.toContain('varanda');

    const album = await controller.exportMomentsAlbum('default-user', 'tok', personId);
    expect(album.count).toBe(1);
    expect(album.html).toContain('Café da manhã na varanda');

    // 2. Visão de fora exige esfriar antes (Item 31)
    await expect(
      controller.createReflection('default-user', 'tok', {
        personId,
        kind: 'after_fight',
        cooledDown: false,
        facts: 'Discutimos sobre horário',
      }),
    ).rejects.toThrow(BadRequestException);

    const { reflection, safetyNotice } = await controller.createReflection('default-user', 'tok', {
      personId,
      kind: 'after_fight',
      cooledDown: true,
      facts: 'Me ameaçou e estou com medo de voltar para casa depois da discussão',
      neutralObserverView: 'Precisamos priorizar segurança',
    });
    expect(reflection.cooledDown).toBe(true);
    expect(safetyNotice.triggered).toBe(true);

    // 3. Combinado e revisão (Item 32)
    const { agreement } = await controller.createAgreement('default-user', 'tok', {
      personId,
      title: 'Avisar quando for atrasar',
      reviewDate: '2026-06-01',
    });
    expect(agreement.status).toBe('active');

    const reviewed = await service.reviewAgreement('default-user', 'tok', agreement.id, {
      outcome: 'needs_change',
      reviewNote: 'Ajustar horário limite',
      nextReviewDate: '2026-07-01',
    });
    expect(reviewed.agreement.status).toBe('needs_change');
    expect(reviewed.agreement.lastReviewOutcome).toBe('needs_change');

    const retired = await service.reviewAgreement('default-user', 'tok', agreement.id, {
      outcome: 'retired',
    });
    expect(retired.agreement.status).toBe('retired');
    expect(retired.agreement.reviewDate).toBeNull();
  });

  it('cobre listagens, validações de erro, exclusões e delegação do controller', async () => {
    const dek = generateDek();
    const personId = new Types.ObjectId().toHexString();
    const missingId = new Types.ObjectId().toHexString();
    const personDoc = {
      _id: personId,
      userId: 'default-user',
      encryptedPayload: encryptPayload(dek, { displayName: 'Marina' }),
    };

    const personModel = {
      findOne: jest.fn().mockReturnValue({
        lean: () => ({ exec: jest.fn().mockResolvedValue(personDoc) }),
      }),
    };
    const momentModel = {
      find: jest.fn().mockReturnValue({
        sort: () => ({ lean: () => ({ exec: jest.fn().mockResolvedValue([]) }) }),
      }),
      deleteOne: jest
        .fn()
        .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue({ deletedCount: 1 }) })
        .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue({ deletedCount: 0 }) }),
    };
    const reflectionModel = {
      find: jest.fn().mockReturnValue({
        sort: () => ({ lean: () => ({ exec: jest.fn().mockResolvedValue([]) }) }),
      }),
      create: jest.fn().mockImplementation(async (doc: Record<string, unknown>) => ({
        toObject: () => ({ _id: new Types.ObjectId(), ...doc, createdAt: new Date() }),
      })),
      deleteOne: jest
        .fn()
        .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue({ deletedCount: 1 }) })
        .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue({ deletedCount: 0 }) }),
    };
    const agreementModel = {
      find: jest.fn().mockReturnValue({
        sort: () => ({ lean: () => ({ exec: jest.fn().mockResolvedValue([]) }) }),
      }),
      findOne: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) }),
      deleteOne: jest
        .fn()
        .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue({ deletedCount: 1 }) })
        .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue({ deletedCount: 0 }) }),
    };
    const vault = {
      requireDek: jest.fn().mockReturnValue(dek),
      today: async () => new Date().toISOString().slice(0, 10),
    };

    const service = new RelationshipJournalService(
      personModel as never,
      momentModel as never,
      reflectionModel as never,
      agreementModel as never,
      vault as never,
    );
    const controller = new RelationshipJournalController(service);

    await expect(
      service.createMoment('default-user', 'tok', {
        personId,
        text: 'Teste',
        photoDataUrl: 'data:image/svg+xml;base64,PHN2Zz4=',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(await controller.listMoments('default-user', 'tok', personId)).toEqual([]);
    expect(await controller.listReflections('default-user', 'tok', personId, 'weekly')).toEqual([]);
    expect(await controller.listAgreements('default-user', 'tok', personId)).toEqual([]);

    const weekly = await controller.createReflection('default-user', 'tok', {
      personId,
      kind: 'weekly',
      whatWasGood: 'Almoço tranquilo',
    });
    expect(weekly.reflection.kind).toBe('weekly');

    expect(await controller.deleteMoment('default-user', 'tok', missingId)).toEqual({
      deleted: true,
      id: missingId,
    });
    await expect(service.deleteMoment('default-user', 'tok', missingId)).rejects.toThrow(
      NotFoundException,
    );

    expect(await controller.deleteReflection('default-user', 'tok', missingId)).toEqual({
      deleted: true,
      id: missingId,
    });
    await expect(service.deleteReflection('default-user', 'tok', missingId)).rejects.toThrow(
      NotFoundException,
    );

    expect(await controller.deleteAgreement('default-user', 'tok', missingId)).toEqual({
      deleted: true,
      id: missingId,
    });
    await expect(service.deleteAgreement('default-user', 'tok', missingId)).rejects.toThrow(
      NotFoundException,
    );
    await expect(
      controller.reviewAgreement('default-user', 'tok', missingId, { outcome: 'works' }),
    ).rejects.toThrow(NotFoundException);
  });
});
