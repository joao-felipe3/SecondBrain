import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { localDayKey, normalizeTzOffset } from '../gamification/rules/game-days.util';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { ProtectedWindowService } from '../shared/protected-window/protected-window.service';
import { userIdOr } from '../shared/user/default-user';
import type {
  RegisterBiometricDto,
  SetupVaultDto,
  UnlockBiometricDto,
  UnlockVaultDto,
  UpdateVaultSettingsDto,
} from './relationships.dto';
import type { WrappedDekEnvelope } from './relationships.types';
import { computeProtectedWindowBounds } from './relationship-dates-time.rules';
import { dueFilters } from './relationship-due.rules';
import { RelationshipCareItem } from './schemas/relationship-care-item.schema';
import { RelationshipDate } from './schemas/relationship-date.schema';
import { RelationshipGift } from './schemas/relationship-gift.schema';
import { RelationshipProtectedBlock } from './schemas/relationship-protected-block.schema';
import { RelationshipThread } from './schemas/relationship-thread.schema';
import { RelationshipVault } from './schemas/relationship-vault.schema';
import {
  generateDek,
  generateRecoveryCode,
  generateSessionToken,
  hashSessionToken,
  normalizeRecoveryCode,
  unwrapDek,
  wrapDek,
} from './vault-crypto.util';
import { validateSpkiPublicKey, verifyWebAuthnAssertion } from './webauthn-verify.util';

interface ActiveVaultSession {
  userId: string;
  dek: Buffer;
  expiresAt: number;
  autoLockMs: number;
}

export interface VaultStatusView {
  initialized: boolean;
  unlocked: boolean;
  paused: boolean;
  autoLockMinutes: number;
  discreteNotifications: boolean;
  offDateTreatsEnabled: boolean;
  researchAiEnabled: boolean;
  biometricEnabled: boolean;
  biometricCredentialId: string | null;
  biometricLabel: string | null;
  /** Quantos lembretes discretos estão prontos hoje (sempre 0 quando pausado; nunca revela nome/conteúdo). */
  dueDiscreteReminderCount: number;
  discreteReminderText: string | null;
}

export interface VaultUnlockResult {
  vaultToken: string;
  expiresAt: string;
  status: VaultStatusView;
}

export interface VaultSetupResult extends VaultUnlockResult {
  /** Código de recuperação único exibido uma só vez na criação do cofre (Item 40). */
  recoveryCode: string;
}

interface BiometricVaultDoc extends RelationshipVault {
  biometricEnvelope?: WrappedDekEnvelope | null;
}

/**
 * Gerenciador do Diário Trancado (Fase 20, itens 40, 41 e 45).
 * Mantém a DEK apenas em memória efêmera enquanto a sessão de desbloqueio está ativa,
 * com bloqueio automático por inatividade e sem jamais persistir senha ou DEK em texto plano.
 */
@Injectable()
export class RelationshipVaultService {
  private readonly sessions = new Map<string, ActiveVaultSession>();
  private readonly biometricChallenges = new Map<string, { challenge: string; expiresAt: number }>();

  constructor(
    @InjectModel(RelationshipVault.name)
    private readonly vaultModel: Model<RelationshipVault>,
    @InjectModel(RelationshipThread.name)
    private readonly threadModel: Model<RelationshipThread>,
    @Optional()
    @InjectModel(RelationshipDate.name)
    private readonly dateModel?: Model<RelationshipDate>,
    @Optional()
    @InjectModel(RelationshipGift.name)
    private readonly giftModel?: Model<RelationshipGift>,
    @Optional()
    private readonly protectedWindows?: ProtectedWindowService,
    @Optional()
    @InjectModel(RelationshipProtectedBlock.name)
    private readonly blockModel?: Model<RelationshipProtectedBlock>,
    @Optional()
    @InjectModel(RelationshipCareItem.name)
    private readonly careModel?: Model<RelationshipCareItem>,
    @Optional()
    private readonly ledger?: GameLedgerService,
  ) {}

  /** O dia da pessoa, e não o de Londres: à noite no Brasil, o servidor já estaria no dia seguinte. */
  async today(userId: string | undefined, now: Date = new Date()): Promise<string> {
    const state = await this.ledger?.getState(userIdOr(userId)).catch(() => null);
    return localDayKey(now, normalizeTzOffset(state?.tzOffsetMinutes ?? 0));
  }

  /** Quantos lembretes há até hoje, sem abrir nada cifrado. */
  private async countDue(uid: string): Promise<number> {
    const due = dueFilters(uid, await this.today(uid));
    const counts = await Promise.all([
      this.threadModel.countDocuments(due.threads).exec(),
      this.dateModel?.countDocuments(due.dates).exec(),
      this.giftModel?.countDocuments(due.gifts).exec(),
      this.careModel?.countDocuments(due.care).exec(),
      this.blockModel?.countDocuments(due.blocks).exec(),
    ]);
    return counts.reduce<number>((sum, count) => sum + (count ?? 0), 0);
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [hash, session] of this.sessions.entries()) {
      if (session.expiresAt <= now) {
        session.dek.fill(0);
        this.sessions.delete(hash);
      }
    }
  }

  private openSession(
    userId: string,
    dek: Buffer,
    autoLockMinutes: number,
  ): {
    token: string;
    expiresAt: Date;
  } {
    this.pruneExpired();
    const token = generateSessionToken();
    const autoLockMs = Math.max(1, Math.min(120, autoLockMinutes)) * 60_000;
    const expiresAt = Date.now() + autoLockMs;
    this.sessions.set(hashSessionToken(token), {
      userId,
      dek: Buffer.from(dek),
      expiresAt,
      autoLockMs,
    });
    return { token, expiresAt: new Date(expiresAt) };
  }

  private lookupSession(userId: string, rawToken?: string | null): ActiveVaultSession | null {
    if (!rawToken) return null;
    this.pruneExpired();
    const session = this.sessions.get(hashSessionToken(rawToken.trim()));
    if (!session || session.userId !== userId) return null;
    session.expiresAt = Date.now() + session.autoLockMs;
    return session;
  }

  requireDek(userId: string | undefined, rawToken?: string | null): Buffer {
    const uid = userIdOr(userId);
    const session = this.lookupSession(uid, rawToken);
    if (!session) {
      throw new ForbiddenException('Diário trancado. Destranque o Quarto para acessar.');
    }
    return session.dek;
  }

  async getStatus(userId: string | undefined, rawToken?: string | null): Promise<VaultStatusView> {
    const uid = userIdOr(userId);
    const doc = await this.vaultModel
      .findOne({ userId: { $eq: uid } })
      .lean()
      .exec();

    if (!doc) {
      return {
        initialized: false,
        unlocked: false,
        paused: false,
        autoLockMinutes: 10,
        discreteNotifications: true,
        offDateTreatsEnabled: true,
        researchAiEnabled: true,
        biometricEnabled: false,
        biometricCredentialId: null,
        biometricLabel: null,
        dueDiscreteReminderCount: 0,
        discreteReminderText: null,
      };
    }

    const paused = doc.paused === true;
    const unlocked = Boolean(this.lookupSession(uid, rawToken));
    const dueCount = paused ? 0 : await this.countDue(uid);

    return {
      initialized: true,
      unlocked,
      paused,
      autoLockMinutes: doc.autoLockMinutes ?? 10,
      discreteNotifications: doc.discreteNotifications !== false,
      offDateTreatsEnabled: doc.offDateTreatsEnabled !== false,
      researchAiEnabled: doc.researchAiEnabled !== false,
      biometricEnabled: Boolean(doc.biometricCredentialId),
      biometricCredentialId: doc.biometricCredentialId ?? null,
      biometricLabel: doc.biometricLabel ?? null,
      dueDiscreteReminderCount: dueCount,
      discreteReminderText: dueCount > 0 ? 'Você tem um lembrete' : null,
    };
  }

  async setupVault(userId: string | undefined, dto: SetupVaultDto): Promise<VaultSetupResult> {
    const uid = userIdOr(userId);
    const existing = await this.vaultModel
      .findOne({ userId: { $eq: uid } })
      .lean()
      .exec();
    if (existing) {
      throw new ConflictException('O Diário Trancado já foi configurado.');
    }

    const passphrase = dto.passphrase?.trim();
    if (!passphrase || passphrase.length < 4) {
      throw new BadRequestException('Escolha uma senha ou PIN de pelo menos 4 caracteres.');
    }

    const autoLockMinutes = dto.autoLockMinutes ?? 10;
    const dek = generateDek();
    const recoveryCode = generateRecoveryCode();
    const [passphraseEnvelope, recoveryEnvelope] = await Promise.all([
      wrapDek(dek, passphrase),
      wrapDek(dek, normalizeRecoveryCode(recoveryCode)),
    ]);

    await this.vaultModel.create({
      userId: uid,
      passphraseEnvelope,
      recoveryEnvelope,
      autoLockMinutes,
      paused: false,
      discreteNotifications: true,
      offDateTreatsEnabled: true,
      researchAiEnabled: true,
      biometricCredentialId: null,
      biometricLabel: null,
    });

    const { token, expiresAt } = this.openSession(uid, dek, autoLockMinutes);
    dek.fill(0);

    return {
      vaultToken: token,
      expiresAt: expiresAt.toISOString(),
      recoveryCode,
      status: await this.getStatus(uid, token),
    };
  }

  async unlockVault(userId: string | undefined, dto: UnlockVaultDto): Promise<VaultUnlockResult> {
    const uid = userIdOr(userId);
    const doc = await this.vaultModel.findOne({ userId: { $eq: uid } }).exec();
    if (!doc) {
      throw new NotFoundException('Configure o Diário Trancado antes de destrancar.');
    }

    let dek: Buffer | null = null;
    if (dto.passphrase?.trim()) {
      dek = await unwrapDek(doc.passphraseEnvelope, dto.passphrase.trim());
    } else if (dto.recoveryCode?.trim()) {
      const normalized = normalizeRecoveryCode(dto.recoveryCode);
      dek = await unwrapDek(doc.recoveryEnvelope, normalized);
      if (dek && dto.newPassphrase?.trim()) {
        doc.passphraseEnvelope = await wrapDek(dek, dto.newPassphrase.trim());
        await doc.save();
      }
    } else {
      throw new BadRequestException('Informe a senha/PIN ou o código de recuperação.');
    }

    if (!dek) {
      // 403, e não 401: 401 é a sessão do aplicativo, e o site pediria a senha da Guilda no lugar
      throw new ForbiddenException('Senha ou código de recuperação incorreto.');
    }

    const { token, expiresAt } = this.openSession(uid, dek, doc.autoLockMinutes ?? 10);
    dek.fill(0);

    return {
      vaultToken: token,
      expiresAt: expiresAt.toISOString(),
      status: await this.getStatus(uid, token),
    };
  }

  /** Troca o código de recuperação: o antigo deixa de valer, e o novo só aparece nesta resposta. */
  async renewRecoveryCode(
    userId: string | undefined,
    rawToken: string | undefined,
  ): Promise<{ recoveryCode: string }> {
    const uid = userIdOr(userId);
    const dek = this.requireDek(uid, rawToken);
    const recoveryCode = generateRecoveryCode();
    const recoveryEnvelope = await wrapDek(dek, normalizeRecoveryCode(recoveryCode));
    await this.vaultModel.updateOne({ userId: { $eq: uid } }, { $set: { recoveryEnvelope } }).exec();
    return { recoveryCode };
  }

  lockVault(userId: string | undefined, rawToken?: string | null): { locked: true } {
    const uid = userIdOr(userId);
    if (rawToken) {
      const hash = hashSessionToken(rawToken.trim());
      const session = this.sessions.get(hash);
      if (session && session.userId === uid) {
        session.dek.fill(0);
        this.sessions.delete(hash);
      }
    } else {
      for (const [hash, session] of this.sessions.entries()) {
        if (session.userId === uid) {
          session.dek.fill(0);
          this.sessions.delete(hash);
        }
      }
    }
    return { locked: true };
  }

  async updateSettings(
    userId: string | undefined,
    rawToken: string | undefined,
    dto: UpdateVaultSettingsDto,
  ): Promise<VaultStatusView> {
    const uid = userIdOr(userId);
    const doc = await this.vaultModel.findOne({ userId: { $eq: uid } }).exec();
    if (!doc) throw new NotFoundException('Diário Trancado ainda não configurado.');

    // Retomar da pausa pode ocorrer mesmo trancado; demais ajustes exigem cofre destrancado.
    const onlyUnpausing =
      dto.paused === false &&
      dto.autoLockMinutes === undefined &&
      dto.discreteNotifications === undefined &&
      dto.offDateTreatsEnabled === undefined &&
      dto.researchAiEnabled === undefined &&
      dto.newPassphrase === undefined;

    if (!onlyUnpausing) {
      const dek = this.requireDek(uid, rawToken);
      if (dto.newPassphrase?.trim()) {
        doc.passphraseEnvelope = await wrapDek(dek, dto.newPassphrase.trim());
      }
    }

    if (typeof dto.autoLockMinutes === 'number') {
      doc.autoLockMinutes = dto.autoLockMinutes;
      const session = this.lookupSession(uid, rawToken);
      if (session) {
        session.autoLockMs = dto.autoLockMinutes * 60_000;
        session.expiresAt = Date.now() + session.autoLockMs;
      }
    }
    if (typeof dto.paused === 'boolean') {
      doc.paused = dto.paused;
      if (dto.paused) {
        this.lockVault(uid);
        await this.protectedWindows?.removeAllForUser(uid).catch(() => undefined);
      } else {
        await this.restoreFutureProtectedWindows(uid);
      }
    }
    if (typeof dto.discreteNotifications === 'boolean') {
      doc.discreteNotifications = dto.discreteNotifications;
    }
    if (typeof dto.offDateTreatsEnabled === 'boolean') {
      doc.offDateTreatsEnabled = dto.offDateTreatsEnabled;
    }
    if (typeof dto.researchAiEnabled === 'boolean') {
      doc.researchAiEnabled = dto.researchAiEnabled;
    }

    await doc.save();
    return this.getStatus(uid, rawToken);
  }

  private async restoreFutureProtectedWindows(uid: string): Promise<void> {
    if (!this.protectedWindows || !this.blockModel) return;
    const now = new Date();
    const today = await this.today(uid);
    const blocks = await this.blockModel
      .find({ userId: { $eq: uid }, status: 'scheduled', date: { $gte: today } })
      .lean()
      .exec();
    for (const b of blocks) {
      const bounds = computeProtectedWindowBounds(
        b.date,
        b.reservedStartMinute ?? b.startMinute,
        b.reservedDurationMinutes ?? b.durationMinutes,
        b.tzOffsetMinutes ?? 0,
      );
      if (bounds.endAt <= now) continue;
      await this.protectedWindows
        .upsertWindow(uid, {
          sourceRefId: String(b._id),
          startAt: bounds.startAt,
          endAt: bounds.endAt,
          silenceGuardian: b.silenceGuardian !== false,
          muteWorkNotices: b.muteWorkNotices !== false,
        })
        .catch(() => undefined);
    }
  }

  private biometricWrappingSecret(uid: string, credentialId: string): string {
    const pepper =
      process.env.VAULT_BIOMETRIC_PEPPER ||
      process.env.JWT_SECRET ||
      'secondbrain-local-biometric-pepper';
    return hashSessionToken(`${pepper}:${uid}:${credentialId}`);
  }

  /** Emite desafio WebAuthn de uso único (2 min) para desbloqueio biométrico sem segredo no localStorage. */
  issueBiometricChallenge(userId: string | undefined): { challenge: string } {
    const uid = userIdOr(userId);
    const challenge = generateSessionToken();
    this.biometricChallenges.set(uid, { challenge, expiresAt: Date.now() + 120_000 });
    return { challenge };
  }

  /** Ativa biometria opcional (WebAuthn FIDO2): valida chave pública SPKI e cifra DEK no servidor. */
  async registerBiometric(
    userId: string | undefined,
    rawToken: string | undefined,
    dto: RegisterBiometricDto,
  ): Promise<{ status: VaultStatusView }> {
    const uid = userIdOr(userId);
    const dek = this.requireDek(uid, rawToken);
    const credentialId = dto.credentialId.trim();
    const publicKeySpki = dto.publicKeySpki.trim();
    if (!validateSpkiPublicKey(publicKeySpki)) {
      throw new BadRequestException('Chave pública WebAuthn inválida ou algoritmo não suportado.');
    }
    const biometricEnvelope = await wrapDek(dek, this.biometricWrappingSecret(uid, credentialId));

    await this.vaultModel
      .updateOne(
        { userId: { $eq: uid } },
        {
          $set: {
            biometricCredentialId: credentialId,
            biometricLabel: (dto.label ?? 'Biometria deste aparelho').trim(),
            biometricPublicKeySpki: publicKeySpki,
            biometricSignCount: 0,
            biometricEnvelope,
          },
        },
        { strict: false },
      )
      .exec();

    return { status: await this.getStatus(uid, rawToken) };
  }

  async unlockWithBiometric(
    userId: string | undefined,
    dto: UnlockBiometricDto,
  ): Promise<VaultUnlockResult> {
    const uid = userIdOr(userId);
    const pending = this.biometricChallenges.get(uid);
    this.biometricChallenges.delete(uid);
    if (!pending || pending.expiresAt < Date.now() || pending.challenge !== dto.challenge.trim()) {
      throw new ForbiddenException('Desafio biométrico expirado ou inválido. Tente novamente.');
    }

    const doc = (await this.vaultModel
      .findOne({ userId: { $eq: uid } })
      .lean()
      .exec()) as BiometricVaultDoc | null;
    if (!doc?.biometricCredentialId || !doc.biometricEnvelope || !doc.biometricPublicKeySpki) {
      throw new NotFoundException('Biometria não está ativa neste Diário.');
    }
    const credentialId = dto.credentialId.trim();
    if (doc.biometricCredentialId !== credentialId) {
      throw new ForbiddenException('Credencial biométrica não reconhecida.');
    }

    const verification = verifyWebAuthnAssertion({
      publicKeySpkiBase64Url: doc.biometricPublicKeySpki,
      expectedChallenge: pending.challenge,
      clientDataJsonBase64Url: dto.clientDataJSON,
      authenticatorDataBase64Url: dto.authenticatorData,
      signatureBase64Url: dto.signature,
      previousSignCount: doc.biometricSignCount ?? 0,
    });
    if (!verification.valid) {
      throw new ForbiddenException(verification.reason);
    }

    const dek = await unwrapDek(doc.biometricEnvelope, this.biometricWrappingSecret(uid, credentialId));
    if (!dek) {
      throw new ForbiddenException('Não foi possível destrancar com biometria. Use sua senha.');
    }
    if (verification.signCount > (doc.biometricSignCount ?? 0)) {
      await this.vaultModel
        .updateOne(
          { userId: { $eq: uid } },
          { $set: { biometricSignCount: verification.signCount } },
          { strict: false },
        )
        .exec();
    }

    const { token, expiresAt } = this.openSession(uid, dek, doc.autoLockMinutes ?? 10);
    dek.fill(0);
    return {
      vaultToken: token,
      expiresAt: expiresAt.toISOString(),
      status: await this.getStatus(uid, token),
    };
  }

  async clearBiometric(
    userId: string | undefined,
    rawToken: string | undefined,
  ): Promise<VaultStatusView> {
    const uid = userIdOr(userId);
    this.requireDek(uid, rawToken);
    await this.vaultModel
      .updateOne(
        { userId: { $eq: uid } },
        {
          $set: {
            biometricCredentialId: null,
            biometricLabel: null,
            biometricPublicKeySpki: null,
            biometricSignCount: 0,
            biometricEnvelope: null,
          },
        },
        { strict: false },
      )
      .exec();
    return this.getStatus(uid, rawToken);
  }
}
