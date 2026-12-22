import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash, randomBytes } from 'node:crypto';
import type { Request } from 'express';
import type { Model } from 'mongoose';
import { DEFAULT_USER_ID } from '../user/default-user';
import { AuthSession, type AuthSessionDocument } from './auth-session.schema';
import { OwnerCredential, type OwnerCredentialDocument } from './owner-credential.schema';
import { hashPassword, verifyPassword } from './password-hash';
import { SESSION_MS, sessionTokenOf } from './session-cookie';
import { SessionResolver } from './session-resolver';

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Senha e sessões do dono (ADR-025). O app é de uma pessoa: a sessão é sempre do usuário padrão. */
@Injectable()
export class AuthService extends SessionResolver {
  constructor(
    @InjectModel(OwnerCredential.name) private readonly owners: Model<OwnerCredentialDocument>,
    @InjectModel(AuthSession.name) private readonly sessions: Model<AuthSessionDocument>,
  ) {
    super();
  }

  /** Cria ou troca a senha e encerra todas as sessões. Só o comando do servidor chama. */
  async setPassword(password: string): Promise<{ closedSessions: number }> {
    const passwordHash = await hashPassword(password);
    await this.owners.updateOne(
      { userId: DEFAULT_USER_ID },
      { $set: { passwordHash } },
      { upsert: true },
    );
    const { deletedCount } = await this.sessions.deleteMany({ userId: DEFAULT_USER_ID });
    return { closedSessions: deletedCount };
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

  async logout(request: Pick<Request, 'headers'>): Promise<void> {
    const token = sessionTokenOf(request);
    if (token) await this.sessions.deleteOne({ tokenHash: hashToken(token) });
  }

  async resolve(request: Pick<Request, 'headers'>): Promise<string | null> {
    const token = sessionTokenOf(request);
    if (!token) return null;
    // a limpeza do MongoDB passa de minuto em minuto: a validade é conferida aqui
    const session = await this.sessions
      .findOne({ tokenHash: hashToken(token), expiresAt: { $gt: new Date() } })
      .lean();
    return session?.userId ?? null;
  }
}
