import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AIModule } from '../ai/ai.module';
import { GamificationModule } from '../gamification/gamification.module';
import { PomodoroModule } from '../pomodoro/pomodoro.module';
import { SettingsModule } from '../settings/settings.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { RpgTaskListener } from './listeners/rpg-task.listener';
import { RpgController } from './rpg.controller';
import { RealmLore, RealmLoreSchema } from './schemas/realm-lore.schema';
import { RpgEntity, RpgEntitySchema } from './schemas/rpg-entity.schema';
import { RpgGenerationJob, RpgGenerationJobSchema } from './schemas/rpg-generation-job.schema';
import { BossGateService } from './services/boss-gate.service';
import { RpgQueryService } from './services/rpg-query.service';
import { RpgQueueService } from './services/rpg-queue.service';

const rpgFeature = MongooseModule.forFeature([
  { name: RpgEntity.name, schema: RpgEntitySchema },
  { name: RealmLore.name, schema: RealmLoreSchema },
  { name: RpgGenerationJob.name, schema: RpgGenerationJobSchema },
]);

@Module({
  imports: [AIModule, SettingsModule, TaskStoreModule, PomodoroModule, GamificationModule, rpgFeature],
  controllers: [RpgController],
  providers: [RpgQueueService, RpgQueryService, BossGateService, RpgTaskListener],
  exports: [RpgQueueService, BossGateService, rpgFeature],
})
export class RpgModule {}
