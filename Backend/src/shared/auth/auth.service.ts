import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash, randomBytes } from 'node:crypto';
import type { Model } from 'mongoose';
import { DEFAULT_USER_ID } from '../user/default-user';
import { AuthSession, type AuthSessionDocument } from './auth-session.schema';
import { DeviceCredential, type DeviceCredentialDocument } from './device-credential.schema';
import type { OutsideKeyKind } from './outside-key.schema';
import { OutsideKeysService, type OutsideAccess } from './outside-keys.service';
import { OwnerCredential, type OwnerCredentialDocument } from './owner-credential.schema';
import { hashPassword, verifyPassword } from './password-hash';
import { SESSION_MS, sessionTokenOf } from './session-cookie';
import { SessionResolver, type SessionSource } from './session-resolver';

/** O começo diz o que é: ajuda a pessoa a colar a coisa certa e as varreduras de segredo a reconhecer. */
const DEVICE_PREFIX = 'sbg_';
/** De quanto em quanto tempo o "último uso" é gravado: o Guardião fala com o servidor a cada 30 s. */
const LAST_USED_EVERY_MS = 10 * 60_000;

export interface DeviceView {
  id: string;
  name: string;
  createdAt?: Date;
  lastUsedAt?: Date;
}

const viewOf = (device: DeviceCredentialDocument): DeviceView => ({
  id: String(device._id),
  name: device.name,
  createdAt: device.createdAt,
  lastUsedAt: device.lastUsedAt,
});

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Senha e sessões do dono (ADR-025). O app é de uma pessoa: a sessão é sempre do usuário padrão. */
@Injectable()
export class AuthService extends SessionResolver {
  constructor(
    @InjectModel(OwnerCredential.name) private readonly owners: Model<OwnerCredentialDocument>,
    @InjectModel(AuthSession.name) private readonly sessions: Model<AuthSessionDocument>,
    @InjectModel(DeviceCredential.name) private readonly devices: Model<DeviceCredentialDocument>,
    private readonly outsideKeys: OutsideKeysService,
  ) {
    super();
  }

  /**
   * Cria ou troca a senha, encerra as sessões e cancela os aparelhos e as chaves de fora: quem entrou sem permissão pode ter criado uma
   * credencial. Só o comando do servidor chama.
   */
  async setPassword(
    password: string,
  ): Promise<{ closedSessions: number; revokedDevices: number; revokedKeys: number }> {
    const passwordHash = await hashPassword(password);
    await this.owners.updateOne(
      { userId: DEFAULT_USER_ID },
      { $set: { passwordHash } },
      { upsert: true },
    );
    const { deletedCount } = await this.sessions.deleteMany({ userId: DEFAULT_USER_ID });
    const devices = await this.devices.deleteMany({ userId: DEFAULT_USER_ID });
    const revokedKeys = await this.outsideKeys.revokeAll(DEFAULT_USER_ID);
    return { closedSessions: deletedCount, revokedDevices: devices.deletedCount, revokedKeys };
  }

  /** O token da sessão nova, ou `null` se a senha não confere. */
  async login(password: string): Promise<string | null> {
    const owner = await this.owners.findOne({ userId: DEFAULT_USER_ID }).lean();
    if (!(await verifyPassword(password, owner?.passwordHash ?? null))) return null;
    const token = randomBytes(32).toString('base64url');
    await this.sessions.create({
      tokenHash: hashToken(token),
      userId: DEFAULT_USER_ID,
      expiresAt: new Date(Date.now() + SESSION_MS),
    });
    return token;
  }

  async logout(request: SessionSource): Promise<void> {
    const token = sessionTokenOf(request);
    if (token) await this.sessions.deleteOne({ tokenHash: hashToken(token) });
  }

  async resolve(request: SessionSource): Promise<string | null> {
    const token = sessionTokenOf(request);
    if (!token) return null;
    // a limpeza do MongoDB passa de minuto em minuto: a validade é conferida aqui
    const session = await this.sessions
      .findOne({ tokenHash: hashToken(token), expiresAt: { $gt: new Date() } })
      .lean();
    return session?.userId ?? null;
  }

  override async resolveDevice(request: SessionSource): Promise<string | null> {
    const token = /^Bearer (sbg_[\w-]{43})$/.exec(request.headers.authorization ?? '')?.[1];
    if (!token) return null;
    const device = await this.devices.findOne({ tokenHash: hashToken(token) }).lean();
    if (!device) return null;
    const now = Date.now();
    if (now - (device.lastUsedAt?.getTime() ?? 0) > LAST_USED_EVERY_MS) {
      await this.devices.updateOne({ _id: device._id }, { $set: { lastUsedAt: new Date(now) } });
    }
    return device.userId;
  }

  override resolveOutside(request: SessionSource, kind: OutsideKeyKind): Promise<OutsideAccess | null> {
    return this.outsideKeys.resolve(request, kind);
  }

  async listDevices(userId: string): Promise<DeviceView[]> {
    return (await this.devices.find({ userId }).sort({ createdAt: -1 })).map(viewOf);
  }

  async createDevice(userId: string, name: string): Promise<DeviceView & { token: string }> {
    const token = DEVICE_PREFIX + randomBytes(32).toString('base64url');
    const device = await this.devices.create({ tokenHash: hashToken(token), userId, name });
    return { ...viewOf(device), token };
  }

  async revokeDevice(userId: string, id: string): Promise<void> {
    await this.devices.deleteOne({ _id: id, userId });
  }
}
