import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Checkin, CheckinSchema, Player, PlayerSchema, XpEntry, XpEntrySchema } from './player.schema';
import { PlayerService } from './player.service';
import { PlayerController } from './player.controller';
import { PlayerEventsListener } from './listeners/player-events.listener';

/** Herói do jogador (fase 6): XP, nível, humor e equipamento. */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Player.name, schema: PlayerSchema },
      { name: XpEntry.name, schema: XpEntrySchema },
      { name: Checkin.name, schema: CheckinSchema },
    ]),
  ],
  controllers: [PlayerController],
  providers: [PlayerService, PlayerEventsListener],
  exports: [PlayerService],
})
export class PlayerModule {}
