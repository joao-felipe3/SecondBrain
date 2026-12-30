import { Module } from '@nestjs/common';
import { BackupModule } from '../backup/backup.module';
import { DataResetController } from './data-reset.controller';
import { DataResetService } from './data-reset.service';

@Module({ imports: [BackupModule], controllers: [DataResetController], providers: [DataResetService] })
export class DataResetModule {}
