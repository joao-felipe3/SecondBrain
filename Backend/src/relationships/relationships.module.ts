import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RoutineModule } from '../routine/routine.module';
import { RelationshipCareGiftsController } from './relationship-care-gifts.controller';
import { RelationshipCareGiftsService } from './relationship-care-gifts.service';
import { RelationshipVaultService } from './relationship-vault.service';
import { RelationshipsController } from './relationships.controller';
import { RelationshipsService } from './relationships.service';
import {
  RelationshipCareItem,
  RelationshipCareItemSchema,
} from './schemas/relationship-care-item.schema';
import { RelationshipDate, RelationshipDateSchema } from './schemas/relationship-date.schema';
import { RelationshipGift, RelationshipGiftSchema } from './schemas/relationship-gift.schema';
import { RelationshipNote, RelationshipNoteSchema } from './schemas/relationship-note.schema';
import { RelationshipPerson, RelationshipPersonSchema } from './schemas/relationship-person.schema';
import { RelationshipThread, RelationshipThreadSchema } from './schemas/relationship-thread.schema';
import { RelationshipVault, RelationshipVaultSchema } from './schemas/relationship-vault.schema';

const relationshipsFeature = MongooseModule.forFeature([
  { name: RelationshipVault.name, schema: RelationshipVaultSchema },
  { name: RelationshipPerson.name, schema: RelationshipPersonSchema },
  { name: RelationshipNote.name, schema: RelationshipNoteSchema },
  { name: RelationshipThread.name, schema: RelationshipThreadSchema },
  { name: RelationshipCareItem.name, schema: RelationshipCareItemSchema },
  { name: RelationshipDate.name, schema: RelationshipDateSchema },
  { name: RelationshipGift.name, schema: RelationshipGiftSchema },
]);

/**
 * Módulo de Relacionamentos — Quarto & Diário Trancado (Fase 20, ADR-052).
 * Isolado do jogo (zero GamificationModule), fora da memória/busca global e cifrado em repouso.
 */
@Module({
  imports: [relationshipsFeature, RoutineModule],
  controllers: [RelationshipsController, RelationshipCareGiftsController],
  providers: [RelationshipVaultService, RelationshipsService, RelationshipCareGiftsService],
  exports: [
    RelationshipVaultService,
    RelationshipsService,
    RelationshipCareGiftsService,
    relationshipsFeature,
  ],
})
export class RelationshipsModule {}
