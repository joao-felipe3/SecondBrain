import { Types } from 'mongoose';

type WithToObject = { toObject?: (options?: Record<string, unknown>) => unknown };

/**
 * Copia um documento Mongoose (ou o resultado de um `lean()`) para um objeto puro: ids viram texto, datas continuam
 * `Date`, subdocumentos e arrays do Mongoose viram objetos e arrays comuns. É a base dos mapeadores dos repositórios
 * (Fase 7, itens 4 a 6): nada que sai de um repositório carrega getters, `save()` ou referência ao banco.
 */
export function toPlain(source: unknown): unknown {
  if (source === null || source === undefined) return source;
  if (source instanceof Types.ObjectId) return source.toHexString();
  if (source instanceof Date) return new Date(source.getTime());
  if (Array.isArray(source)) return source.map((item) => toPlain(item));
  if (typeof source !== 'object') return source;

  const doc = source as WithToObject;
  const raw =
    typeof doc.toObject === 'function'
      ? doc.toObject({ depopulate: true, virtuals: false, getters: false })
      : source;
  if (raw instanceof Types.ObjectId) return raw.toHexString();

  const plain: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    plain[key] = toPlain(value);
  }
  return plain;
}

/**
 * Valor solto do banco como texto, igual ao `String(valor)` de antes; objeto vira `[object Object]` como antes, só que
 * dito de propósito (a regra `no-base-to-string` pede).
 */
export function scalarText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint' ||
    typeof value === 'symbol'
  ) {
    return value.toString();
  }
  if (value instanceof Types.ObjectId) return value.toHexString();
  if (value instanceof Date) return value.toString();
  // quem chama já tirou null e undefined: aqui só sobra objeto (ou função)
  return Object.prototype.toString.call(value) as string;
}

/** Id (ObjectId, texto ou documento populado) como texto; `undefined` quando não há. */
export function idOf(value: unknown): string | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  if (value instanceof Types.ObjectId) return value.toHexString();
  if (typeof value === 'object' && '_id' in value) return idOf(value._id);
  return scalarText(value);
}

/** Data lida do banco ou de um texto; `undefined` quando não há ou é inválida. */
export function dateOf(value: unknown): Date | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value as string | number);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** Número lido do banco; `undefined` quando não há ou não é número. */
export function numberOf(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

/** Texto lido do banco; `undefined` quando não há. */
export function textOf(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  return scalarText(value);
}

/** Lista de textos lida do banco; `undefined` quando o campo não existe. */
export function textListOf(value: unknown): string[] | undefined {
  // documento antigo com um valor solto num campo de lista: o Mongoose hidratado já virava `[valor]`; o `lean()` não
  if (typeof value === 'string') return value ? [value] : [];
  if (!Array.isArray(value)) return undefined;
  return value.map((item) => idOf(item) ?? '').filter((item) => item !== '');
}

/** Tira as chaves com valor `undefined`, para o objeto ter só os campos que o documento tinha. */
export function compact<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}
