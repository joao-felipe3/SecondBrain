import { Module } from '@nestjs/common';
import { GamificationModule } from '../gamification/gamification.module';
import { MonitoringModule } from '../monitoring/monitoring.module';
import { VitalAlertsListener } from './vital-alerts.listener';

/** Liga os vitais aos avisos leves. Fica fora da gamificação porque a Vigília já depende dela. */
@Module({
  imports: [GamificationModule, MonitoringModule],
  providers: [VitalAlertsListener],
})
export class VitalAlertsModule {}
