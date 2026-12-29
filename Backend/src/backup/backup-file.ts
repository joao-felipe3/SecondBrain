/**
 * O arquivo de backup: cabeçalho aberto e, depois dele, BSON comprimido (gzip) e cifrado (AES-256-GCM).
 *
 *   "SBBACKUP" | versão (1 byte) | sal (16) | nonce (12) | conteúdo cifrado | selo de autenticidade (16)
 *
 * O conteúdo é uma sequência de registros: um byte de tipo e um documento BSON inteiro, com os bytes que vieram do
 * banco. Assim data, ObjectId, Decimal e vetor voltam idênticos. O selo acusa senha errada, corte e adulteração.
 */
import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { open } from 'node:fs/promises';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';

const MAGIC = Buffer.from('SBBACKUP');
const VERSION = 1;
const SALT_BYTES = 16;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const HEADER_BYTES = MAGIC.length + 1 + SALT_BYTES + NONCE_BYTES;
/** Menor documento BSON possível, e um teto acima dos 16 MB do MongoDB. */
const MIN_BSON = 5;
const MAX_BSON = 17 * 1024 * 1024;

export const PASSPHRASE_MIN_LENGTH = 16;

export enum RecordKind {
  /** começo de uma coleção: nome, opções e índices */
  Collection = 1,
  Document = 2,
  /** último registro: a contagem e a impressão de cada coleção */
  Summary = 3,
}

export interface BackupRecord {
  kind: RecordKind;
  bson: Buffer;
}

function deriveKey(passphrase: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(passphrase, salt, 32, { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  );
}

/** Grava os registros num arquivo novo (nunca por cima de outro). */
export async function writeBackupFile(
  path: string,
  passphrase: string,
  records: AsyncIterable<BackupRecord>,
): Promise<void> {
  const salt = randomBytes(SALT_BYTES);
  const nonce = randomBytes(NONCE_BYTES);
  const header = Buffer.concat([MAGIC, Buffer.from([VERSION]), salt, nonce]);
  const cipher = createCipheriv('aes-256-gcm', await deriveKey(passphrase, salt), nonce);
  cipher.setAAD(header);

  async function* bytes() {
    for await (const { kind, bson } of records) {
      yield Buffer.from([kind]);
      yield bson;
    }
  }
  let started = false;
  const envelope = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      if (!started) this.push(header);
      started = true;
      done(null, chunk);
    },
    flush(done) {
      this.push(cipher.getAuthTag());
      done();
    },
  });
  // aberto antes: se a leitura falhar logo, o arquivo já existe e quem chamou consegue apagá-lo. Aberto pela própria
  // `pipeline`, no Node 20 ele às vezes aparecia depois da falha e sobrava na pasta
  const target = await open(path, 'wx', 0o600);
  await pipeline(
    Readable.from(bytes(), { objectMode: false }),
    createGzip(),
    cipher,
    envelope,
    target.createWriteStream(),
  );
}

/**
 * Lê os registros em ordem. O selo só é conferido no fim, então quem vai gravar o que leu precisa antes percorrer o
 * arquivo inteiro uma vez (`verifyBackupFile`).
 */
export async function* readBackupFile(path: string, passphrase: string): AsyncGenerator<BackupRecord> {
  const header = Buffer.alloc(HEADER_BYTES);
  const tag = Buffer.alloc(TAG_BYTES);
  const file = await open(path, 'r');
  let size: number;
  try {
    size = (await file.stat()).size;
    if (size <= HEADER_BYTES + TAG_BYTES) throw new Error('O arquivo está incompleto.');
    await file.read(header, 0, HEADER_BYTES, 0);
    await file.read(tag, 0, TAG_BYTES, size - TAG_BYTES);
  } finally {
    await file.close();
  }
  if (!header.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('Este arquivo não é um backup.');
  if (header[MAGIC.length] !== VERSION) throw new Error('Versão de backup desconhecida.');
  const salt = header.subarray(MAGIC.length + 1, MAGIC.length + 1 + SALT_BYTES);
  const decipher = createDecipheriv(
    'aes-256-gcm',
    await deriveKey(passphrase, salt),
    header.subarray(HEADER_BYTES - NONCE_BYTES),
  );
  decipher.setAAD(header);
  decipher.setAuthTag(tag);

  const plain = createGunzip();
  // a falha chega a quem lê pelo próprio `plain`, que a `pipeline` destrói com o erro
  const flow = pipeline(
    createReadStream(path, { start: HEADER_BYTES, end: size - TAG_BYTES - 1 }),
    decipher,
    plain,
  );
  flow.catch(() => undefined);
  try {
    let pending = Buffer.alloc(0);
    for await (const chunk of plain as AsyncIterable<Buffer>) {
      pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
      let offset = 0;
      while (pending.length - offset >= 1 + MIN_BSON) {
        const length = pending.readInt32LE(offset + 1);
        if (length < MIN_BSON || length > MAX_BSON) throw new Error('registro inválido');
        if (pending.length - offset < 1 + length) break;
        yield {
          kind: pending[offset],
          bson: Buffer.from(pending.subarray(offset + 1, offset + 1 + length)),
        };
        offset += 1 + length;
      }
      pending = pending.subarray(offset);
    }
    await flow;
    if (pending.length) throw new Error('sobrou um pedaço de registro');
  } catch {
    throw new Error('Não deu para abrir o backup: a senha está errada ou o arquivo está danificado.');
  } finally {
    plain.destroy();
  }
}
