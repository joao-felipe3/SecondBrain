import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdventureModule } from '../adventure/adventure.module';
import { GamificationModule } from '../gamification/gamification.module';
import { VitalEvent, VitalEventSchema } from '../gamification/schemas/vital-event.schema';
import { MonitoringModule } from '../monitoring/monitoring.module';
import { InterventionLog, InterventionLogSchema } from '../monitoring/schemas/intervention-log.schema';
import { PomodoroModule } from '../pomodoro/pomodoro.module';
import { RecoveryController } from './recovery.controller';
import { RecoveryService } from './recovery.service';

/** Quests de Recuperação e pausa ultradiana. Fica fora da gamificação porque usa a Vigília, que já depende dela. */
@Module({
  imports: [
    GamificationModule,
    MonitoringModule,
    AdventureModule,
    // as sessões de foco são do PomodoroModule; o ritmo só as lê
    PomodoroModule,
    MongooseModule.forFeature([
      { name: InterventionLog.name, schema: InterventionLogSchema },
      { name: VitalEvent.name, schema: VitalEventSchema },
    ]),
  ],
  controllers: [RecoveryController],
  providers: [RecoveryService],
  exports: [RecoveryService],
})
export class RecoveryModule {}
