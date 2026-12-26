import { Controller, Get, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { type BackupStatus, DailyBackupService } from './daily-backup.service';

/** O backup é do banco inteiro, não de uma pessoa: por isso as rotas não leem o usuário. */
@ApiTags('backup')
@Controller('backup')
export class BackupController {
  constructor(private readonly backups: DailyBackupService) {}

  @Get()
  @ApiOperation({ summary: 'Quando saiu o último backup, e se a rotina está funcionando' })
  status(): Promise<BackupStatus> {
    return this.backups.status();
  }

  @Post()
  @ApiOperation({ summary: 'Faz um backup agora, no servidor. Se falhar, a resposta traz `failing`' })
  async create(): Promise<BackupStatus> {
    if ((await this.backups.status()).enabled) await this.backups.backupNow();
    return this.backups.status();
  }
}
