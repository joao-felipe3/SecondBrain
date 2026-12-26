import { envNumber, envString } from '../config/env';
import { PASSPHRASE_MIN_LENGTH } from './backup-file';
import { DEFAULT_KEEP_DAYS } from './backup-folder';

export function requiredEnv(name: string): string {
  const value = envString(name);
  if (!value) throw new Error(`Falta ${name} no .env.`);
  return value;
}

export function backupPassphrase(): string {
  const value = requiredEnv('BACKUP_PASSPHRASE');
  if (value.length < PASSPHRASE_MIN_LENGTH) {
    throw new Error(`BACKUP_PASSPHRASE precisa de ${PASSPHRASE_MIN_LENGTH} caracteres ou mais.`);
  }
  return value;
}

export function backupKeepDays(): number {
  const configured = envNumber('BACKUP_KEEP_DAYS') ?? 0;
  return configured > 0 ? configured : DEFAULT_KEEP_DAYS;
}
