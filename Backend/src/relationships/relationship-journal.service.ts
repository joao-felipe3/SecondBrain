import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { userIdOr } from '../shared/user/default-user';
import type {
  CreateAgreementDto,
  CreateMomentDto,
  CreateReflectionDto,
  ReviewAgreementDto,
} from './relationship-journal.dto';
import {
  buildMomentsAlbumHtml,
  isAgreementDueForReview,
  mapOutcomeToAgreementStatus,
  sanitizePhotoDataUrl,
  type AgreementView,
  type MomentView,
  type ReflectionView,
} from './relationship-journal.rules';
import { RelationshipVaultService } from './relationship-vault.service';
import { detectSafetyConcern } from './relationships.rules';
import type { PersonDecryptedPayload, SafetySupportNotice } from './relationships.types';
import {
  RelationshipAgreement,
  type AgreementReviewOutcome,
  type AgreementStatus,
} from './schemas/relationship-agreement.schema';
import { RelationshipMoment } from './schemas/relationship-moment.schema';
import { RelationshipPerson } from './schemas/relationship-person.schema';
import { RelationshipReflection, type ReflectionKind } from './schemas/relationship-reflection.schema';
import { decryptPayload, encryptPayload } from './vault-crypto.util';

interface MomentPayload {
  title: string;
  text: string;
  photoDataUrl: string | null;
  photoCaption: string;
}

interface ReflectionPayload {
  whatWasGood: string;
  whatSheMentioned: string;
  whatToSayToHer: string;
  reviewedGratitudeIds: string[];
  whatIFeel: string;
  whatINeed: string;
  whatIWantToTalk: string;
  cooledDown: boolean;
  facts: string;
  neutralObserverView: string;
  obstaclesNextTime: string;
  whatToAskHer: string;
}

interface AgreementPayload {
  title: string;
  details: string;
  agreedDate: string;
  lastReviewedAt: string | null;
  lastReviewOutcome: AgreementReviewOutcome | null;
  reviewNote: string;
}

function assertObjectId(id: string, label: string): void {
  if (!isValidObjectId(id)) throw new BadRequestException(`${label} inválido.`);
}

function asId(raw: unknown): string {
  return String(raw);
}

/**
 * Fase 20 — Fatia 4: Diário de momentos (foto cifrada + álbum), Reflexão semanal (3 min + Gratidão),
 * "Meu lado", "Visão de fora" pós-briga (7 min após esfriar) e Combinados sem contador de falhas.
 */
@Injectable()
export class RelationshipJournalService {
  constructor(
    @InjectModel(RelationshipPerson.name)
    private readonly personModel: Model<RelationshipPerson>,
    @InjectModel(RelationshipMoment.name)
    private readonly momentModel: Model<RelationshipMoment>,
    @InjectModel(RelationshipReflection.name)
    private readonly reflectionModel: Model<RelationshipReflection>,
    @InjectModel(RelationshipAgreement.name)
    private readonly agreementModel: Model<RelationshipAgreement>,
    private readonly vault: RelationshipVaultService,
  ) {}

  private async getOwnedPerson(uid: string, personId: string): Promise<RelationshipPerson> {
    assertObjectId(personId, 'ID da pessoa');
    const doc = await this.personModel
      .findOne({ _id: { $eq: String(personId) }, userId: { $eq: uid } })
      .lean()
      .exec();
    if (!doc) throw new NotFoundException('Pessoa não encontrada no Diário.');
    return doc;
  }

  private decryptMoment(dek: Buffer, doc: Record<string, unknown>): MomentView {
    const payload = decryptPayload<MomentPayload>(
      dek,
      doc.encryptedPayload as Parameters<typeof decryptPayload>[1],
    );
    return {
      id: asId(doc._id),
      personId: String(doc.personId),
      date: String(doc.date),
      hasPhoto: Boolean(doc.hasPhoto && payload.photoDataUrl),
      title: payload.title ?? '',
      text: payload.text ?? '',
      photoDataUrl: payload.photoDataUrl ?? null,
      photoCaption: payload.photoCaption ?? '',
      createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : new Date().toISOString(),
    };
  }

  private decryptReflection(dek: Buffer, doc: Record<string, unknown>): ReflectionView {
    const payload = decryptPayload<ReflectionPayload>(
      dek,
      doc.encryptedPayload as Parameters<typeof decryptPayload>[1],
    );
    return {
      id: asId(doc._id),
      personId: String(doc.personId),
      kind: doc.kind as ReflectionKind,
      date: String(doc.date),
      whatWasGood: payload.whatWasGood ?? '',
      whatSheMentioned: payload.whatSheMentioned ?? '',
      whatToSayToHer: payload.whatToSayToHer ?? '',
      reviewedGratitudeIds: Array.isArray(payload.reviewedGratitudeIds)
        ? payload.reviewedGratitudeIds
        : [],
      whatIFeel: payload.whatIFeel ?? '',
      whatINeed: payload.whatINeed ?? '',
      whatIWantToTalk: payload.whatIWantToTalk ?? '',
      cooledDown: Boolean(payload.cooledDown),
      facts: payload.facts ?? '',
      neutralObserverView: payload.neutralObserverView ?? '',
      obstaclesNextTime: payload.obstaclesNextTime ?? '',
      whatToAskHer: payload.whatToAskHer ?? '',
      createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : new Date().toISOString(),
    };
  }

  private decryptAgreement(dek: Buffer, doc: Record<string, unknown>, today: string): AgreementView {
    const payload = decryptPayload<AgreementPayload>(
      dek,
      doc.encryptedPayload as Parameters<typeof decryptPayload>[1],
    );
    const status = (doc.status as AgreementStatus) ?? 'active';
    const reviewDate = (doc.reviewDate as string | null) ?? null;
    return {
      id: asId(doc._id),
      personId: String(doc.personId),
      status,
      reviewDate,
      dueForReview: isAgreementDueForReview(status, reviewDate, today),
      title: payload.title ?? '',
      details: payload.details ?? '',
      agreedDate: payload.agreedDate ?? today,
      lastReviewedAt: payload.lastReviewedAt ?? null,
      lastReviewOutcome: payload.lastReviewOutcome ?? null,
      reviewNote: payload.reviewNote ?? '',
      createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : new Date().toISOString(),
    };
  }

  // --------------------------------------------------------------------------- Diário de Momentos (Item 28)

  async listMoments(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
  ): Promise<MomentView[]> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');
    const docs = await this.momentModel
      .find({ userId: { $eq: uid }, personId: { $eq: String(personId) } })
      .sort({ date: -1, createdAt: -1 })
      .lean()
      .exec();
    return docs.map((d) => this.decryptMoment(dek, d as unknown as Record<string, unknown>));
  }

  async createMoment(
    userId: string | undefined,
    vaultToken: string | undefined,
    dto: CreateMomentDto,
  ): Promise<{ moment: MomentView; safetyNotice: SafetySupportNotice }> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    await this.getOwnedPerson(uid, dto.personId);

    const safePhoto = sanitizePhotoDataUrl(dto.photoDataUrl);
    if (dto.photoDataUrl && !safePhoto) {
      throw new BadRequestException(
        'Foto inválida ou grande demais. Use imagem PNG, JPEG ou WebP otimizada.',
      );
    }

    const payload: MomentPayload = {
      title: dto.title?.trim() ?? '',
      text: dto.text.trim(),
      photoDataUrl: safePhoto,
      photoCaption: dto.photoCaption?.trim() ?? '',
    };

    const created = await this.momentModel.create({
      userId: uid,
      personId: String(dto.personId),
      date: dto.date ?? (await this.vault.today(uid)),
      hasPhoto: Boolean(safePhoto),
      encryptedPayload: encryptPayload(dek, payload),
    });

    return {
      moment: this.decryptMoment(dek, created.toObject() as unknown as Record<string, unknown>),
      safetyNotice: detectSafetyConcern(`${payload.title} ${payload.text} ${payload.photoCaption}`),
    };
  }

  async deleteMoment(
    userId: string | undefined,
    vaultToken: string | undefined,
    id: string,
  ): Promise<{ deleted: true; id: string }> {
    const uid = userIdOr(userId);
    this.vault.requireDek(uid, vaultToken);
    assertObjectId(id, 'ID do momento');
    const res = await this.momentModel
      .deleteOne({ _id: { $eq: String(id) }, userId: { $eq: uid } })
      .exec();
    if (!res.deletedCount) throw new NotFoundException('Momento não encontrado.');
    return { deleted: true, id };
  }

  async exportMomentsAlbum(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
  ): Promise<{ fileName: string; html: string; count: number }> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    const personDoc = await this.getOwnedPerson(uid, personId);
    const personPayload = decryptPayload<PersonDecryptedPayload>(dek, personDoc.encryptedPayload);
    const moments = await this.listMoments(uid, vaultToken, personId);
    const html = buildMomentsAlbumHtml(personPayload.displayName, moments);
    return {
      fileName: `album-momentos-${await this.vault.today(uid)}.html`,
      html,
      count: moments.length,
    };
  }

  // --------------------------------------------------------------------------- Reflexões (Itens 14, 29, 30, 31)

  async listReflections(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
    kind?: ReflectionKind,
  ): Promise<ReflectionView[]> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');
    const filter: Record<string, unknown> = {
      userId: { $eq: uid },
      personId: { $eq: String(personId) },
    };
    if (kind) filter.kind = kind;
    const docs = await this.reflectionModel.find(filter).sort({ date: -1, createdAt: -1 }).lean().exec();
    return docs.map((d) => this.decryptReflection(dek, d as unknown as Record<string, unknown>));
  }

  async createReflection(
    userId: string | undefined,
    vaultToken: string | undefined,
    dto: CreateReflectionDto,
  ): Promise<{ reflection: ReflectionView; safetyNotice: SafetySupportNotice }> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    await this.getOwnedPerson(uid, dto.personId);

    if (dto.kind === 'after_fight' && dto.cooledDown !== true) {
      throw new BadRequestException(
        'O exercício "Visão de fora" só deve ser feito depois de esfriar um pouco. Respire e volte quando estiver mais calmo.',
      );
    }

    const payload: ReflectionPayload = {
      whatWasGood: dto.whatWasGood?.trim() ?? '',
      whatSheMentioned: dto.whatSheMentioned?.trim() ?? '',
      whatToSayToHer: dto.whatToSayToHer?.trim() ?? '',
      reviewedGratitudeIds: dto.reviewedGratitudeIds ?? [],
      whatIFeel: dto.whatIFeel?.trim() ?? '',
      whatINeed: dto.whatINeed?.trim() ?? '',
      whatIWantToTalk: dto.whatIWantToTalk?.trim() ?? '',
      cooledDown: dto.cooledDown === true,
      facts: dto.facts?.trim() ?? '',
      neutralObserverView: dto.neutralObserverView?.trim() ?? '',
      obstaclesNextTime: dto.obstaclesNextTime?.trim() ?? '',
      whatToAskHer: dto.whatToAskHer?.trim() ?? '',
    };

    const created = await this.reflectionModel.create({
      userId: uid,
      personId: String(dto.personId),
      kind: dto.kind,
      date: dto.date ?? (await this.vault.today(uid)),
      encryptedPayload: encryptPayload(dek, payload),
    });

    const combinedText = [
      payload.whatWasGood,
      payload.whatSheMentioned,
      payload.whatToSayToHer,
      payload.whatIFeel,
      payload.whatINeed,
      payload.whatIWantToTalk,
      payload.facts,
      payload.neutralObserverView,
      payload.obstaclesNextTime,
      payload.whatToAskHer,
    ].join(' ');

    return {
      reflection: this.decryptReflection(dek, created.toObject() as unknown as Record<string, unknown>),
      safetyNotice: detectSafetyConcern(combinedText),
    };
  }

  async deleteReflection(
    userId: string | undefined,
    vaultToken: string | undefined,
    id: string,
  ): Promise<{ deleted: true; id: string }> {
    const uid = userIdOr(userId);
    this.vault.requireDek(uid, vaultToken);
    assertObjectId(id, 'ID da reflexão');
    const res = await this.reflectionModel
      .deleteOne({ _id: { $eq: String(id) }, userId: { $eq: uid } })
      .exec();
    if (!res.deletedCount) throw new NotFoundException('Reflexão não encontrada.');
    return { deleted: true, id };
  }

  // --------------------------------------------------------------------------- Combinados (Item 32)

  async listAgreements(
    userId: string | undefined,
    vaultToken: string | undefined,
    personId: string,
  ): Promise<AgreementView[]> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(personId, 'ID da pessoa');
    const today = await this.vault.today(uid);
    const docs = await this.agreementModel
      .find({ userId: { $eq: uid }, personId: { $eq: String(personId) } })
      .sort({ createdAt: -1 })
      .lean()
      .exec();
    return docs.map((d) => this.decryptAgreement(dek, d as unknown as Record<string, unknown>, today));
  }

  async createAgreement(
    userId: string | undefined,
    vaultToken: string | undefined,
    dto: CreateAgreementDto,
  ): Promise<{ agreement: AgreementView; safetyNotice: SafetySupportNotice }> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    await this.getOwnedPerson(uid, dto.personId);
    const today = await this.vault.today(uid);

    const payload: AgreementPayload = {
      title: dto.title.trim(),
      details: dto.details?.trim() ?? '',
      agreedDate: dto.agreedDate ?? today,
      lastReviewedAt: null,
      lastReviewOutcome: null,
      reviewNote: '',
    };

    const created = await this.agreementModel.create({
      userId: uid,
      personId: String(dto.personId),
      status: 'active',
      reviewDate: dto.reviewDate ?? null,
      encryptedPayload: encryptPayload(dek, payload),
    });

    return {
      agreement: this.decryptAgreement(
        dek,
        created.toObject() as unknown as Record<string, unknown>,
        today,
      ),
      safetyNotice: detectSafetyConcern(`${payload.title} ${payload.details}`),
    };
  }

  async reviewAgreement(
    userId: string | undefined,
    vaultToken: string | undefined,
    id: string,
    dto: ReviewAgreementDto,
  ): Promise<{ agreement: AgreementView; safetyNotice: SafetySupportNotice }> {
    const uid = userIdOr(userId);
    const dek = this.vault.requireDek(uid, vaultToken);
    assertObjectId(id, 'ID do combinado');
    const today = await this.vault.today(uid);

    const doc = await this.agreementModel
      .findOne({ _id: { $eq: String(id) }, userId: { $eq: uid } })
      .exec();
    if (!doc) throw new NotFoundException('Combinado não encontrado.');

    const current = decryptPayload<AgreementPayload>(dek, doc.encryptedPayload);
    const nextPayload: AgreementPayload = {
      ...current,
      lastReviewedAt: today,
      lastReviewOutcome: dto.outcome,
      reviewNote: dto.reviewNote !== undefined ? dto.reviewNote.trim() : current.reviewNote,
    };

    doc.status = mapOutcomeToAgreementStatus(dto.outcome);
    if (dto.outcome === 'retired') {
      doc.reviewDate = null;
    } else if (dto.nextReviewDate !== undefined) {
      doc.reviewDate = dto.nextReviewDate;
    } else if (doc.reviewDate && doc.reviewDate <= today) {
      // já foi revisto: sem uma data nova, ele não volta a pedir revisão
      doc.reviewDate = null;
    }
    doc.encryptedPayload = encryptPayload(dek, nextPayload);
    await doc.save();

    return {
      agreement: this.decryptAgreement(dek, doc.toObject() as unknown as Record<string, unknown>, today),
      safetyNotice: detectSafetyConcern(nextPayload.reviewNote),
    };
  }

  async deleteAgreement(
    userId: string | undefined,
    vaultToken: string | undefined,
    id: string,
  ): Promise<{ deleted: true; id: string }> {
    const uid = userIdOr(userId);
    this.vault.requireDek(uid, vaultToken);
    assertObjectId(id, 'ID do combinado');
    const res = await this.agreementModel
      .deleteOne({ _id: { $eq: String(id) }, userId: { $eq: uid } })
      .exec();
    if (!res.deletedCount) throw new NotFoundException('Combinado não encontrado.');
    return { deleted: true, id };
  }
}
