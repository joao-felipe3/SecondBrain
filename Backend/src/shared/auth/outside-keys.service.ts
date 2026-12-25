import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash, randomBytes } from 'node:crypto';
import type { Model } from 'mongoose';
import { authRequired } from './auth-required';
import { OutsideKey, type OutsideKeyDocument, type OutsideKeyKind } from './outside-key.schema';
import type { SessionSource } from './session-resolver';

/** O começo diz o que é: a pessoa cola a coisa certa, e as varreduras de segredo reconhecem. */
const PREFIX: Record<OutsideKeyKind, string> = { capture: 'sbc_', claude: 'sbm_' };
const BEARER = /^Bearer (sb[cm]_[\w-]{43})$/;
const LAST_USED_EVERY_MS = 10 * 60_000;

export interface OutsideAccess {
  userId: string;
  readNotes: boolean;
}

export interface OutsideKeyView {
  id: string;
  kind: OutsideKeyKind;
  name: string;
  readNotes: boolean;
  /** Foi criada antes de a API pedir senha e deixou de valer. */
  expired: boolean;
  createdAt?: Date;
  lastUsedAt?: Date;
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const isExpired = ({ madeWhileOpen }: Pick<OutsideKey, 'madeWhileOpen'>) =>
  madeWhileOpen && authRequired();

const viewOf = (key: OutsideKeyDocument): OutsideKeyView => ({
  id: String(key._id),
  kind: key.kind,
  name: key.name,
  readNotes: key.readNotes,
  expired: isExpired(key),
  createdAt: key.createdAt,
  lastUsedAt: key.lastUsedAt,
});

/** As chaves de fora (ADR-040), separadas da do Guardião: cancelar uma não mexe nas outras. */
@Injectable()
export class OutsideKeysService {
  constructor(@InjectModel(OutsideKey.name) private readonly keys: Model<OutsideKeyDocument>) {}

  /** O que a chave do pedido permite, ou `null` se ela não vale ou é de outro tipo. */
  async resolve({ headers }: SessionSource, kind: OutsideKeyKind): Promise<OutsideAccess | null> {
    const token = BEARER.exec(headers.authorization ?? '')?.[1];
    if (!token) return null;
    const key = await this.keys.findOne({ tokenHash: hashToken(token), kind }).lean();
    if (!key || isExpired(key)) return null;
    const now = Date.now();
    if (now - (key.lastUsedAt?.getTime() ?? 0) > LAST_USED_EVERY_MS) {
      await this.keys.updateOne({ _id: key._id }, { $set: { lastUsedAt: new Date(now) } });
    }
    return { userId: key.userId, readNotes: key.kind === 'claude' && key.readNotes };
  }

  async list(userId: string): Promise<OutsideKeyView[]> {
    return (await this.keys.find({ userId }).sort({ createdAt: -1 })).map(viewOf);
  }

  async create(
    userId: string,
    kind: OutsideKeyKind,
    name: string,
  ): Promise<OutsideKeyView & { token: string }> {
    const token = PREFIX[kind] + randomBytes(32).toString('base64url');
    const key = await this.keys.create({
      tokenHash: hashToken(token),
      userId,
      kind,
      name,
      madeWhileOpen: !authRequired(),
    });
    return { ...viewOf(key), token };
  }

  async setReadNotes(userId: string, id: string, readNotes: boolean): Promise<OutsideKeyView> {
    const key = await this.keys.findOneAndUpdate(
      { _id: id, userId, kind: 'claude' },
      { $set: { readNotes } },
      { returnDocument: 'after' },
    );
    if (!key) throw new NotFoundException('Esta chave não existe mais.');
    return viewOf(key);
  }

  async revoke(userId: string, id: string): Promise<void> {
    await this.keys.deleteOne({ _id: id, userId });
  }

  async revokeAll(userId: string): Promise<number> {
    return (await this.keys.deleteMany({ userId })).deletedCount;
  }
}
