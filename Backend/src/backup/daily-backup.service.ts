import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { Connection } from 'mongoose';
import { usesRealDatabase } from '../config/database';
import { envString, isTestEnv } from '../config/env';
import { BackupFailedEvent, DomainEventBus, DomainEvents } from '../shared/events';
import { DEFAULT_USER_ID } from '../shared/user/default-user';
import { backupKeepDays, backupPassphrase, requiredEnv } from './backup-config';
import { backupDate, createBackup, listBackups } from './backup-folder';

const CHECK_EVERY_MS = 15 * 60_000;
/** Hora do servidor. Se ele estava desligado, o backup sai assim que ligar. */
const HOUR = 3;
/** Uma queda rápida da internet se resolve sozinha: a pessoa só é avisada se continuar. */
const FAILURES_BEFORE_ALERT = 3;
const DAY_MS = 86_400_000;

export interface BackupStatus {
  /** `false` quando este servidor não tem pasta de backup configurada. */
  enabled: boolean;
  lastAt: string | null;
  sizeBytes: number | null;
  keepDays: number;
  /** A tentativa mais recente falhou. O motivo só vai para o log, porque pode citar o endereço do banco. */
  failing: boolean;
}

/** Dados de teste não entram na pasta: ocupariam o lugar das cópias de verdade, que têm prazo. */
const backupFolder = () => (usesRealDatabase() ? envString('BACKUP_DIR') : undefined);

/** O último horário de backup que já passou. */
export function lastBackupTime(now: Date): Date {
  const at = new Date(now);
  at.setHours(HOUR, 0, 0, 0);
  if (at > now) at.setDate(at.getDate() - 1);
  return at;
}

/**
 * Um backup criptografado por dia na pasta de `BACKUP_DIR` (Fase 17, Fatia 4). Quem diz se o de hoje já saiu é a própria
 * pasta: reiniciar o servidor não repete nem pula nenhum.
 */
@Injectable()
export class DailyBackupService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('Backup');
  private timer: ReturnType<typeof setInterval> | null = null;
  private running: Promise<boolean> | null = null;
  private failures = 0;
  private alertedAt = 0;

  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly bus: DomainEventBus,
  ) {}

  onApplicationBootstrap(): void {
    if (isTestEnv() || !backupFolder()) return;
    this.timer = setInterval(() => void this.tick(), CHECK_EVERY_MS);
    void this.tick();
  }

  /** Espera o que estiver no meio, antes de o banco fechar. */
  async onModuleDestroy(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.running;
  }

  /** Faz o backup do dia, se ele ainda não saiu. */
  async tick(now: Date = new Date()): Promise<void> {
    const { lastAt } = await this.status();
    if (lastAt && new Date(lastAt) >= lastBackupTime(now)) {
      this.failures = 0;
      return;
    }
    await this.backupNow(now);
  }

  /** Dois pedidos ao mesmo tempo dividem o mesmo backup. Devolve se deu certo. */
  backupNow(now: Date = new Date()): Promise<boolean> {
    this.running ??= this.create(now).finally(() => {
      this.running = null;
    });
    return this.running;
  }

  async status(): Promise<BackupStatus> {
    const folder = backupFolder();
    const found = folder ? await this.newest(folder) : null;
    return {
      enabled: Boolean(folder),
      lastAt: found?.at.toISOString() ?? null,
      sizeBytes: found?.size ?? null,
      keepDays: backupKeepDays(),
      failing: this.failures > 0,
    };
  }

  private async newest(folder: string): Promise<{ at: Date; size: number } | null> {
    try {
      const [name] = await listBackups(folder);
      if (!name) return null;
      return { at: backupDate(name)!, size: (await stat(join(folder, name))).size };
    } catch {
      // a pasta ainda não existe ou sumiu: o próximo backup a cria ou conta o motivo
      return null;
    }
  }

  private async create(now: Date): Promise<boolean> {
    try {
      const { db } = this.connection;
      if (!db) throw new Error('Sem conexão com o banco.');
      if (!usesRealDatabase()) throw new Error('O banco de teste não tem backup.');
      const { collections, removed } = await createBackup(
        db,
        requiredEnv('BACKUP_DIR'),
        backupPassphrase(),
        backupKeepDays(),
        now,
      );
      this.failures = 0;
      const records = collections.reduce((sum, { count }) => sum + count, 0);
      this.logger.log(`Backup feito: ${records} registros; vencidos apagados: ${removed.length}`);
      return true;
    } catch (error) {
      this.failures += 1;
      this.logger.warn(`Backup não feito: ${error instanceof Error ? error.message : String(error)}`);
      this.alert(now);
      return false;
    }
  }

  private alert(now: Date): void {
    if (this.failures < FAILURES_BEFORE_ALERT || now.getTime() - this.alertedAt < DAY_MS) return;
    this.alertedAt = now.getTime();
    this.bus.publish(DomainEvents.BackupFailed, new BackupFailedEvent(DEFAULT_USER_ID));
  }
}
