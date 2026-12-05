import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamificationModule } from '../gamification/gamification.module';
import { Checkin, CheckinSchema, Player, PlayerSchema, XpEntry, XpEntrySchema } from './player.schema';
import { PlayerService } from './player.service';
import { PlayerController } from './player.controller';

/**
 * Herói do jogador (fase 6): equipamento e a vista que a arte usa. Nível, XP e humor vêm da gamificação (fonte
 * única). `player_xp` e `player_checkins` ficam como histórico (o XP antigo é importado pela gamificação).
 */
@Module({
  imports: [
    GamificationModule,
    MongooseModule.forFeature([
      { name: Player.name, schema: PlayerSchema },
      { name: XpEntry.name, schema: XpEntrySchema },
      { name: Checkin.name, schema: CheckinSchema },
    ]),
  ],
  controllers: [PlayerController],
  providers: [PlayerService],
  exports: [PlayerService],
})
export class PlayerModule {}
