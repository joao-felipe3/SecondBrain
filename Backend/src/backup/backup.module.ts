import { Module } from '@nestjs/common';
import { BackupController } from './backup.controller';
import { DailyBackupService } from './daily-backup.service';

@Module({
  controllers: [BackupController],
  providers: [DailyBackupService],
  exports: [DailyBackupService],
})
export class BackupModule {}
